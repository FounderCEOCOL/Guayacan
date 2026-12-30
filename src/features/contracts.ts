import { and, asc, desc, eq, isNull, like, lt, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { chargeItems, charges, contractTerms, contracts, epmBills, meters, properties, readings, tenants, units } from "@/db/schema";
import { type Consumption, type Rates, type Service, type Share, shareTotal } from "@/domain/allocation";
import {
  type IsoDate, addDays, addMonths, addPeriods, daysInPeriod, diffDays, endOfTerm, firstDay, maxDate, minDate, periodOf,
} from "@/domain/dates";
import { occupiedDays } from "@/domain/proration";
import { type LeaseKind, increaseCap, increasePct, maxRent } from "@/domain/rent-increase";
import { SERVICE, maskDocument } from "@/lib/format";
import { type Bill, type Contract, consumptionIn, ensureCharge, missingReadings, refreshRent, writeUtilities } from "./billing";
import { type Ctx, RuleError, inTransaction, logActivity } from "./context";
import { type ChargeRow, listCharges } from "./ledger";

export type Term = typeof contractTerms.$inferSelect;
export type ContractStatus = "scheduled" | "active" | "expiring" | "extended" | "leaving" | "ended";

/** A renewal can be agreed from this many days before the term ends. */
export const RENEWAL_WINDOW_DAYS = 90;
export const EXPIRING_DAYS = 60;
/** Law 820 of 2003, arts. 22 to 24: written notice, three months ahead. */
export const NOTICE_MONTHS = 3;

export function contractStatus(contract: Pick<Contract, "moveIn" | "moveOut" | "plannedMoveOut">, endDate: IsoDate, today: IsoDate): ContractStatus {
  if (contract.moveOut) return "ended";
  if (contract.plannedMoveOut) return "leaving";
  if (contract.moveIn > today) return "scheduled";
  if (endDate < today) return "extended";
  return diffDays(today, endDate) <= EXPIRING_DAYS ? "expiring" : "active";
}

export interface ContractRow {
  contract: Contract;
  tenant: typeof tenants.$inferSelect;
  unit: typeof units.$inferSelect;
  property: typeof properties.$inferSelect;
  terms: Term[];
  /** The term in force today, or the last one. */
  current: Term;
  status: ContractStatus;
}

export function listContracts(db: Db, today: IsoDate, filter: { id?: number; unitId?: number; tenantId?: number; propertyId?: number } = {}): ContractRow[] {
  const rows = db
    .select({ contract: contracts, tenant: tenants, unit: units, property: properties })
    .from(contracts)
    .innerJoin(tenants, eq(tenants.id, contracts.tenantId))
    .innerJoin(units, eq(units.id, contracts.unitId))
    .innerJoin(properties, eq(properties.id, units.propertyId))
    .where(
      and(
        filter.id === undefined ? undefined : eq(contracts.id, filter.id),
        filter.unitId === undefined ? undefined : eq(units.id, filter.unitId),
        filter.tenantId === undefined ? undefined : eq(tenants.id, filter.tenantId),
        filter.propertyId === undefined ? undefined : eq(properties.id, filter.propertyId),
      ),
    )
    .orderBy(desc(contracts.moveIn), desc(contracts.id))
    .all();
  const termsByContract = new Map<number, Term[]>();
  for (const term of db.select().from(contractTerms).orderBy(asc(contractTerms.startDate)).all()) {
    termsByContract.set(term.contractId, [...(termsByContract.get(term.contractId) ?? []), term]);
  }
  return rows.map((row) => {
    const terms = termsByContract.get(row.contract.id) ?? [];
    const current = terms.findLast((term) => term.startDate <= today) ?? terms[0]!;
    return { ...row, terms, current, status: contractStatus(row.contract, terms.at(-1)!.endDate, today) };
  });
}

// ── Meters on the way in and out ─────────────────────────────────────────────

export interface MeterNow {
  meterId: number;
  service: Service;
  serial: string;
  lastValue: number;
  lastReadOn: IsoDate;
}

export function metersOf(db: Db, unitId: number): MeterNow[] {
  return db
    .select()
    .from(meters)
    .where(eq(meters.unitId, unitId))
    .orderBy(asc(meters.id))
    .all()
    .map((meter) => {
      const last = db
        .select()
        .from(readings)
        .where(eq(readings.meterId, meter.id))
        .orderBy(desc(readings.readOn), desc(readings.id))
        .limit(1)
        .get()!;
      return { meterId: meter.id, service: meter.service, serial: meter.serial, lastValue: last.value, lastReadOn: last.readOn };
    });
}

export type ReadingValues = Record<number, number>;

function recordReadings(ctx: Ctx, input: { unitId: number; readOn: IsoDate; kind: "entry" | "exit"; values: ReadingValues; contractId: number | null }): void {
  for (const meter of metersOf(ctx.db, input.unitId)) {
    const value = input.values[meter.meterId];
    if (value === undefined || !Number.isFinite(value)) throw new RuleError("Falta la lectura de {service}.", { service: { lower: SERVICE[meter.service] } });
    if (value < meter.lastValue) {
      throw new RuleError("La lectura de {service} no puede ser menor que la última, {last}.", { service: { lower: SERVICE[meter.service] }, last: { quantity: meter.lastValue } });
    }
    ctx.db
      .insert(readings)
      .values({
        meterId: meter.meterId,
        period: periodOf(input.readOn),
        readOn: input.readOn,
        kind: input.kind,
        previousValue: meter.lastValue,
        value,
        contractId: input.contractId,
      })
      .run();
  }
}

/** Last month's readings must be in before a tenant enters or leaves, or the two would mix. */
function requireClosedMonth(ctx: Ctx, propertyId: number): void {
  const previous = addPeriods(periodOf(ctx.today), -1);
  if (missingReadings(ctx, propertyId, previous) > 0) {
    throw new RuleError("Primero registra las lecturas de {month} de este inmueble, en Servicios.", { month: { month: previous } });
  }
}

// ── New contract ─────────────────────────────────────────────────────────────

export interface NewContract {
  unitId: number;
  tenantId: number;
  moveIn: IsoDate;
  months: number;
  monthlyRent: number;
  dueDay: number;
  occupants: number;
  guarantee: "cosigner" | "insurance" | "deposit";
  guaranteeDetail: string;
  depositAmount: number;
  entryReadings: ReadingValues;
}

export function createContract(ctx: Ctx, input: NewContract): number {
  return inTransaction(ctx, (tx) => {
    const unit = tx.db.select().from(units).where(eq(units.id, input.unitId)).get();
    const tenant = tx.db.select().from(tenants).where(eq(tenants.id, input.tenantId)).get();
    if (!unit || !tenant) throw new RuleError("Elige una unidad y un inquilino.");
    if (tx.db.select().from(contracts).where(and(eq(contracts.unitId, unit.id), isNull(contracts.moveOut))).get()) {
      throw new RuleError("Esta unidad ya tiene un contrato vigente. Registra primero la salida.");
    }
    if (unit.condition !== "ready") throw new RuleError("La unidad está en adecuación. Márcala como lista antes de arrendarla.");
    if (input.moveIn < firstDay(periodOf(tx.today))) throw new RuleError("La entrada debe ser de este mes en adelante.");
    if (input.moveIn > addDays(tx.today, 60)) throw new RuleError("La entrada puede ser máximo dentro de 60 días.");
    const kind: LeaseKind = unit.kind === "commercial" ? "commercial" : "housing";
    if (kind === "housing" && (input.guarantee === "deposit" || input.depositAmount > 0)) {
      throw new RuleError("En vivienda la Ley 820 de 2003 no permite pedir depósito. Usa codeudor o póliza.");
    }
    if (input.guarantee === "deposit" && input.depositAmount <= 0) throw new RuleError("Escribe el valor del depósito.");
    requireClosedMonth(tx, unit.propertyId);

    const year = input.moveIn.slice(0, 4);
    const last = tx.db.select({ number: contracts.number }).from(contracts).where(like(contracts.number, `CT-${year}-%`)).orderBy(desc(contracts.number)).limit(1).get();
    const number = `CT-${year}-${String(Number(last?.number.slice(-3) ?? 0) + 1).padStart(3, "0")}`;
    const contract = tx.db
      .insert(contracts)
      .values({
        number,
        unitId: unit.id,
        tenantId: tenant.id,
        kind,
        moveIn: input.moveIn,
        dueDay: input.dueDay,
        occupants: input.occupants,
        guarantee: input.guarantee,
        guaranteeDetail: input.guaranteeDetail,
        depositAmount: input.guarantee === "deposit" ? input.depositAmount : 0,
      })
      .returning()
      .get();
    tx.db
      .insert(contractTerms)
      .values({ contractId: contract.id, startDate: input.moveIn, endDate: endOfTerm(input.moveIn, input.months), monthlyRent: input.monthlyRent })
      .run();
    // What ran before the keys were handed over is the owner's.
    recordReadings(tx, { unitId: unit.id, readOn: minDate(input.moveIn, tx.today), kind: "entry", values: input.entryReadings, contractId: null });
    if (periodOf(input.moveIn) === periodOf(tx.today)) ensureCharge(tx, contract, periodOf(tx.today));
    logActivity(tx, "contract", { text: "Contrato {number} creado para {name}, entrada {date}", params: { number, name: tenant.fullName, date: { date: input.moveIn } } }, `/contratos/${contract.id}`);
    return contract.id;
  });
}

// ── Renewal ──────────────────────────────────────────────────────────────────

export interface RenewalTerms {
  startDate: IsoDate;
  currentRent: number;
  /** Highest rent the law allows; null when the lease is commercial. */
  maxRent: number | null;
  cpiPct: number;
  cpiYear: number;
  cpiIsCurrent: boolean;
  suggestedRent: number;
}

/** What a renewal can agree today, or null when it is too early or the tenant is leaving. */
export function renewalTerms(row: ContractRow, today: IsoDate): RenewalTerms | null {
  if (row.contract.moveOut || row.contract.plannedMoveOut) return null;
  const last = row.terms.at(-1)!;
  if (diffDays(today, last.endDate) > RENEWAL_WINDOW_DAYS) return null;
  const next = addDays(last.endDate, 1);
  // A term that already ran out renews from next month: months already charged stay as they are.
  const startDate = next >= today ? next : firstDay(addPeriods(periodOf(today), 1));
  const cap = increaseCap(Number(startDate.slice(0, 4)));
  const limit = maxRent(last.monthlyRent, cap.pct);
  return {
    startDate,
    currentRent: last.monthlyRent,
    maxRent: row.contract.kind === "housing" ? limit : null,
    cpiPct: cap.pct,
    cpiYear: cap.year,
    cpiIsCurrent: cap.isCurrent,
    suggestedRent: Math.floor(limit / 1000) * 1000,
  };
}

export function renewContract(ctx: Ctx, contractId: number, input: { months: number; monthlyRent: number }): void {
  inTransaction(ctx, (tx) => {
    const row = listContracts(tx.db, tx.today, { id: contractId })[0];
    if (!row) throw new RuleError("Ese contrato ya no existe.");
    const offer = renewalTerms(row, tx.today);
    if (!offer) throw new RuleError("La renovación se abre {n} días antes de que termine el contrato.", { n: RENEWAL_WINDOW_DAYS });
    if (offer.maxRent !== null && input.monthlyRent > offer.maxRent) {
      throw new RuleError("El aumento supera el IPC de {year} ({pct}). El máximo es {max}.", { year: offer.cpiYear, pct: { percent: offer.cpiPct }, max: { money: offer.maxRent } });
    }
    const pct = increasePct(offer.currentRent, input.monthlyRent);
    tx.db
      .insert(contractTerms)
      .values({
        contractId,
        startDate: offer.startDate,
        endDate: endOfTerm(offer.startDate, input.months),
        monthlyRent: input.monthlyRent,
        increasePct: pct,
      })
      .run();
    if (periodOf(offer.startDate) === periodOf(tx.today)) refreshRent(tx, row.contract, periodOf(tx.today));
    logActivity(
      tx,
      "contract",
      {
        text: "Contrato {number} renovado desde {date} por {rent} ({pct})",
        params: { number: row.contract.number, date: { date: offer.startDate }, rent: { money: input.monthlyRent }, pct: { percent: pct } },
      },
      `/contratos/${contractId}`,
    );
  });
}

// ── Notice and exit ──────────────────────────────────────────────────────────

function activeContract(ctx: Ctx, contractId: number): ContractRow {
  const row = listContracts(ctx.db, ctx.today, { id: contractId })[0];
  if (!row) throw new RuleError("Ese contrato ya no existe.");
  if (row.contract.moveOut) throw new RuleError("Este contrato ya terminó.");
  return row;
}

export const hasShortNotice = (noticeDate: IsoDate, moveOut: IsoDate): boolean => addMonths(noticeDate, NOTICE_MONTHS) > moveOut;

export function registerNotice(ctx: Ctx, contractId: number, input: { plannedMoveOut: IsoDate; reason: string }): void {
  inTransaction(ctx, (tx) => {
    const { contract, tenant } = activeContract(tx, contractId);
    if (input.plannedMoveOut <= tx.today) throw new RuleError("La salida anunciada debe ser futura. Si ya salió, usa «Registrar salida».");
    if (input.plannedMoveOut < contract.moveIn) throw new RuleError("La salida no puede ser antes de la entrada.");
    tx.db
      .update(contracts)
      .set({ plannedMoveOut: input.plannedMoveOut, noticeDate: tx.today, exitReason: input.reason })
      .where(eq(contracts.id, contractId))
      .run();
    logActivity(tx, "contract", { text: "Preaviso de {name}: sale el {date}", params: { name: tenant.fullName, date: { date: input.plannedMoveOut } } }, `/contratos/${contractId}`);
  });
}

export function cancelNotice(ctx: Ctx, contractId: number): void {
  inTransaction(ctx, (tx) => {
    const { contract } = activeContract(tx, contractId);
    if (!contract.plannedMoveOut) throw new RuleError("Este contrato no tiene preaviso.");
    tx.db.update(contracts).set({ plannedMoveOut: null, noticeDate: null, exitReason: null }).where(eq(contracts.id, contractId)).run();
    logActivity(tx, "contract", { text: "Preaviso cancelado en el contrato {number}", params: { number: contract.number } }, `/contratos/${contractId}`);
  });
}

/** A unit's part of the bill's fixed costs for some days, as if every unit counted the same. */
function estimateShare(bill: Bill, rates: Rates, consumption: Consumption, days: number, unitCount: number): Share {
  const part = (cost: number) => Math.round((cost * days) / (unitCount * daysInPeriod(bill.period)));
  return {
    energy: Math.round(consumption.energy * rates.energy),
    water: Math.round(consumption.water * rates.water),
    sewer: Math.round(consumption.water * rates.sewer),
    gas: Math.round(consumption.gas * rates.gas),
    fixed: part(bill.fixedCharges),
    cleaning: part(bill.cleaningCost),
    lighting: part(bill.lightingCost),
  };
}

export interface ExitInput {
  moveOut: IsoDate;
  reason: string;
  readings: ReadingValues;
}

export interface Settlement {
  chargeId: number;
  items: (typeof chargeItems.$inferSelect)[];
  /** The exit month's charge and every older one with something left to pay. */
  charges: ChargeRow[];
  estimatedUtilities: number;
  /** Positive: the tenant still owes. Negative: money to give back. */
  balance: number;
}

/**
 * Ends the contract and settles it that same day. Rent goes down to the days
 * lived in. Utilities whose bill has not arrived are charged from the exit
 * readings at the last known rates: the tenant leaves with a closed account and
 * the owner keeps any difference with the real bill.
 */
export function registerExit(ctx: Ctx, contractId: number, input: ExitInput): Settlement {
  return inTransaction(ctx, (tx) => {
    const { contract, unit, tenant } = activeContract(tx, contractId);
    const period = periodOf(tx.today);
    if (input.moveOut > tx.today) throw new RuleError("Esa fecha es futura. Regístrala como preaviso.");
    if (input.moveOut < maxDate(contract.moveIn, firstDay(period))) {
      throw new RuleError("La salida debe quedar entre el {date} y hoy.", { date: { date: maxDate(contract.moveIn, firstDay(period)) } });
    }
    requireClosedMonth(tx, unit.propertyId);

    const ended: Contract = { ...contract, moveOut: input.moveOut };
    tx.db
      .update(contracts)
      .set({ moveOut: input.moveOut, exitReason: input.reason })
      .where(eq(contracts.id, contractId))
      .run();
    recordReadings(tx, { unitId: unit.id, readOn: input.moveOut, kind: "exit", values: input.readings, contractId });
    tx.db.update(units).set({ condition: "repair" }).where(eq(units.id, unit.id)).run();
    refreshRent(tx, ended, period);
    const charge = tx.db.select().from(charges).where(and(eq(charges.contractId, contractId), eq(charges.period, period))).get()!;

    const bill = tx.db.select().from(epmBills).where(and(eq(epmBills.propertyId, unit.propertyId), lt(epmBills.period, period))).orderBy(desc(epmBills.period)).limit(1).get();
    let estimated = 0;
    if (bill) {
      const rates: Rates = {
        energy: bill.energyCost / bill.energyKwh,
        water: bill.waterCost / bill.waterM3,
        sewer: bill.sewerCost / bill.waterM3,
        gas: bill.gasCost / bill.gasM3,
      };
      const unitCount = tx.db.select({ n: sql<number>`count(*)` }).from(units).where(eq(units.propertyId, unit.propertyId)).get()!.n;
      const open = charge.services === "pending" ? [addPeriods(period, -1), period] : [period];
      for (const month of open) {
        const days = occupiedDays(month, ended);
        const consumption = consumptionIn(tx, unit.propertyId, month).get(contractId) ?? { energy: 0, water: 0, gas: 0 };
        const share = estimateShare(bill, rates, consumption, days, unitCount);
        writeUtilities(tx, { chargeId: charge.id, period: month, share, rates, consumption, days, ratesOf: bill.period });
        estimated += shareTotal(share);
      }
    }
    if (contract.depositAmount > 0) {
      tx.db.insert(chargeItems).values({ chargeId: charge.id, concept: "deposit", period, detail: { text: "Entregado al firmar" }, amount: -contract.depositAmount }).run();
    }
    tx.db.update(charges).set({ dueOn: input.moveOut, services: "included", isFinal: true }).where(eq(charges.id, charge.id)).run();

    const open = listCharges(tx.db, { contractId }).filter((row) => row.id === charge.id || row.balance !== 0);
    const balance = open.reduce((sum, row) => sum + row.balance, 0);
    logActivity(
      tx,
      "contract",
      {
        text: balance > 0 ? "Salida de {name} el {date}. Queda debiendo {amount}" : balance < 0 ? "Salida de {name} el {date}. A su favor {amount}" : "Salida de {name} el {date}. Sin saldo",
        params: { name: tenant.fullName, date: { date: input.moveOut }, amount: { money: Math.abs(balance) } },
      },
      `/contratos/${contractId}`,
    );
    return {
      chargeId: charge.id,
      items: tx.db.select().from(chargeItems).where(eq(chargeItems.chargeId, charge.id)).orderBy(asc(chargeItems.id)).all(),
      charges: open,
      estimatedUtilities: estimated,
      balance,
    };
  });
}

// ── Tenants and units ────────────────────────────────────────────────────────

export interface TenantInput {
  fullName: string;
  documentNumber: string;
  phone: string;
  email: string;
  occupation: string;
}

export function createTenant(ctx: Ctx, input: TenantInput): number {
  const existing = ctx.db.select().from(tenants).where(eq(tenants.documentNumber, input.documentNumber)).get();
  if (existing) throw new RuleError("Ese documento ({document}) ya es de {name}.", { document: maskDocument(existing.documentNumber), name: existing.fullName });
  const { id } = ctx.db.insert(tenants).values(input).returning({ id: tenants.id }).get();
  logActivity(ctx, "tenant", { text: "Inquilino creado: {name}", params: { name: input.fullName } }, `/inquilinos/${id}`);
  return id;
}

export function updateTenant(ctx: Ctx, id: number, input: Pick<TenantInput, "phone" | "email" | "occupation">): void {
  const tenant = ctx.db.update(tenants).set(input).where(eq(tenants.id, id)).returning().get();
  if (!tenant) throw new RuleError("Ese inquilino ya no existe.");
  logActivity(ctx, "tenant", { text: "Datos de contacto actualizados: {name}", params: { name: tenant.fullName } }, `/inquilinos/${id}`);
}

export function markUnitReady(ctx: Ctx, unitId: number): void {
  const unit = ctx.db.update(units).set({ condition: "ready" }).where(eq(units.id, unitId)).returning().get();
  if (!unit) throw new RuleError("Esa unidad ya no existe.");
  logActivity(ctx, "property", { text: "Unidad {code} lista para arrendar", params: { code: unit.code } }, `/unidades/${unitId}`);
}
