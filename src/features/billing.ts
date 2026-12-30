import { and, asc, eq, lte, ne, sql } from "drizzle-orm";
import { chargeItems, charges, contractTerms, contracts, epmBills, meters, payments, readings, units } from "@/db/schema";
import type { Concept, PaymentMethod } from "@/db/schema";
import { type Allocation, type Consumption, type Rates, type Share, allocateBill } from "@/domain/allocation";
import { type IsoDate, type Period, addDays, addPeriods, dateIn, daysInPeriod, firstDay, lastDay } from "@/domain/dates";
import { occupiedDays, rentForPeriod } from "@/domain/proration";
import type { I18n, Message, Text } from "@/lib/i18n";
import { type Ctx, RuleError, inTransaction, logActivity } from "./context";
import { type ChargeRow, listCharges } from "./ledger";

export type Contract = typeof contracts.$inferSelect;
export type Bill = typeof epmBills.$inferSelect;

/** Contracts with at least one day in the month, in one property or in all. */
export function contractsIn(ctx: Ctx, period: Period, propertyId?: number): Contract[] {
  return ctx.db
    .select({ contract: contracts })
    .from(contracts)
    .innerJoin(units, eq(units.id, contracts.unitId))
    .where(
      and(
        lte(contracts.moveIn, lastDay(period)),
        sql`(${contracts.moveOut} is null or ${contracts.moveOut} >= ${firstDay(period)})`,
        propertyId === undefined ? undefined : eq(units.propertyId, propertyId),
      ),
    )
    .orderBy(asc(units.id), asc(contracts.moveIn))
    .all()
    .map((row) => row.contract);
}

function writeRent(ctx: Ctx, contract: Contract, chargeId: number, period: Period): void {
  const terms = ctx.db.select().from(contractTerms).where(eq(contractTerms.contractId, contract.id)).all();
  const rent = rentForPeriod(period, contract, terms);
  ctx.db.delete(chargeItems).where(and(eq(chargeItems.chargeId, chargeId), eq(chargeItems.concept, "rent"))).run();
  for (const part of rent.parts) {
    ctx.db
      .insert(chargeItems)
      .values({
        chargeId,
        concept: "rent",
        period,
        detail: part.days === 30 ? { text: "Mes completo" } : { text: "{days} de 30", params: { days: { count: part.days, noun: "day" } } },
        quantity: part.days,
        unitRate: part.monthlyRent,
        amount: part.amount,
      })
      .run();
  }
}

/** The charge of one contract for one month; created with its rent when missing. */
export function ensureCharge(ctx: Ctx, contract: Contract, period: Period): number | null {
  if (occupiedDays(period, contract) === 0) return null;
  const existing = ctx.db
    .select({ id: charges.id })
    .from(charges)
    .where(and(eq(charges.contractId, contract.id), eq(charges.period, period)))
    .get();
  if (existing) return existing.id;
  const dueOn = dateIn(period, contract.dueDay);
  const { id } = ctx.db
    .insert(charges)
    .values({
      contractId: contract.id,
      period,
      // Someone who moves in after the usual day pays on the way in.
      dueOn: dueOn < contract.moveIn ? contract.moveIn : dueOn,
      services: occupiedDays(addPeriods(period, -1), contract) > 0 ? "pending" : "none",
    })
    .returning({ id: charges.id })
    .get();
  writeRent(ctx, contract, id, period);
  return id;
}

export function refreshRent(ctx: Ctx, contract: Contract, period: Period): void {
  const chargeId = ensureCharge(ctx, contract, period);
  if (chargeId !== null) writeRent(ctx, contract, chargeId, period);
}

// ── Utilities ────────────────────────────────────────────────────────────────

export function billOf(ctx: Ctx, propertyId: number, period: Period): Bill | undefined {
  return ctx.db
    .select()
    .from(epmBills)
    .where(and(eq(epmBills.propertyId, propertyId), eq(epmBills.period, period)))
    .get();
}

/** Meters that still need this month's reading. A meter installed later does not count. */
export function missingReadings(ctx: Ctx, propertyId: number, period: Period): number {
  return ctx.db
    .select({ id: meters.id })
    .from(meters)
    .innerJoin(units, eq(units.id, meters.unitId))
    .where(
      and(
        eq(units.propertyId, propertyId),
        sql`exists (select 1 from ${readings} r where r.meter_id = ${meters.id} and r.read_on <= ${lastDay(period)})`,
        sql`not exists (select 1 from ${readings} r where r.meter_id = ${meters.id} and r.period = ${period} and r.kind = 'monthly')`,
      ),
    )
    .all().length;
}

/** What each contract consumed in the month, from its own readings. */
export function consumptionIn(ctx: Ctx, propertyId: number, period: Period): Map<number, Consumption> {
  const rows = ctx.db
    .select({
      contractId: readings.contractId,
      service: meters.service,
      consumed: sql<number>`sum(${readings.value} - ${readings.previousValue})`,
    })
    .from(readings)
    .innerJoin(meters, eq(meters.id, readings.meterId))
    .innerJoin(units, eq(units.id, meters.unitId))
    .where(and(eq(units.propertyId, propertyId), eq(readings.period, period), sql`${readings.contractId} is not null`))
    .groupBy(readings.contractId, meters.service)
    .all();
  const result = new Map<number, Consumption>();
  for (const row of rows) {
    const usage = result.get(row.contractId!) ?? { energy: 0, water: 0, gas: 0 };
    usage[row.service] = Math.round(row.consumed * 1000) / 1000;
    result.set(row.contractId!, usage);
  }
  return result;
}

/** Splits the property's bill for the month, or null when a piece is missing. */
export function allocationFor(ctx: Ctx, propertyId: number, period: Period): { bill: Bill; allocation: Allocation } | null {
  const bill = billOf(ctx, propertyId, period);
  if (!bill || missingReadings(ctx, propertyId, period) > 0) return null;
  const consumption = consumptionIn(ctx, propertyId, period);
  const present = contractsIn(ctx, period, propertyId);
  const usage = ctx.db
    .select({ id: units.id })
    .from(units)
    .where(eq(units.propertyId, propertyId))
    .orderBy(asc(units.id))
    .all()
    .map((unit) => ({
      unitId: unit.id,
      occupants: present
        .filter((contract) => contract.unitId === unit.id)
        .map((contract) => ({
          contractId: contract.id,
          days: occupiedDays(period, contract),
          consumption: consumption.get(contract.id) ?? { energy: 0, water: 0, gas: 0 },
        })),
    }));
  return { bill, allocation: allocateBill(bill, usage, daysInPeriod(period)) };
}

/** Days to pay for utilities that were split after the charge was already due. */
export const LATE_UTILITIES_DAYS = 5;

const METERED_CONCEPTS = ["energy", "water", "sewer", "gas"] as const;
const SHARED_CONCEPTS = ["fixed", "cleaning", "lighting"] as const;

/** Writes one share of a bill as charge lines, each with the numbers behind it. */
export function writeUtilities(
  ctx: Ctx,
  input: { chargeId: number; period: Period; share: Share; rates: Rates; consumption: Consumption; days: number; ratesOf?: Period },
): void {
  const { chargeId, period, share, rates, consumption, days, ratesOf } = input;
  const rows: (typeof chargeItems.$inferInsert)[] = [];
  const month = ratesOf ?? period;
  const detailOf = (known: Text, estimated: Text): Message => ({ text: ratesOf ? estimated : known, params: { days: { count: days, noun: "day" }, month: { month } } });
  const add = (concept: Concept, detail: Message, quantity: number, unitRate: number, amount: number) => {
    if (amount === 0 && quantity === 0) return;
    rows.push({ chargeId, concept, period, detail, quantity, unitRate, amount });
  };
  for (const concept of METERED_CONCEPTS) {
    const used = consumption[concept === "sewer" ? "water" : concept];
    if (used > 0) add(concept, detailOf("Consumo del contador", "Consumo del contador. Tarifa de {month}"), used, rates[concept], share[concept]);
  }
  for (const concept of SHARED_CONCEPTS) {
    add(concept, detailOf("Parte de {days}", "Parte de {days}. Tarifa de {month}"), days, share[concept] / Math.max(1, days), share[concept]);
  }
  if (rows.length > 0) ctx.db.insert(chargeItems).values(rows).run();
}

function isRentPaid(ctx: Ctx, chargeId: number): boolean {
  const charge = listCharges(ctx.db, { id: chargeId })[0]!;
  return charge.paid >= charge.rent;
}

/**
 * Puts the month's utilities on next month's charges. Safe to run again: the
 * lines are replaced, and a final settlement is never reopened.
 */
export function refreshUtilities(ctx: Ctx, propertyId: number, period: Period): number {
  const result = allocationFor(ctx, propertyId, period);
  if (!result) return 0;
  let updated = 0;
  for (const part of result.allocation.contracts) {
    const charge = ctx.db
      .select()
      .from(charges)
      .where(and(eq(charges.contractId, part.contractId), eq(charges.period, addPeriods(period, 1))))
      .get();
    if (!charge || charge.isFinal) continue;
    ctx.db.delete(chargeItems).where(and(eq(chargeItems.chargeId, charge.id), ne(chargeItems.concept, "rent"))).run();
    writeUtilities(ctx, { chargeId: charge.id, period, rates: result.allocation.rates, ...part });
    // Nobody is late on an amount they could not know: whoever had the rent paid gets a few days.
    const isLateSplit = charge.services === "pending" && charge.dueOn < ctx.today && isRentPaid(ctx, charge.id);
    ctx.db
      .update(charges)
      .set({ services: "included", ...(isLateSplit && { dueOn: addDays(ctx.today, LATE_UTILITIES_DAYS) }) })
      .where(eq(charges.id, charge.id))
      .run();
    updated += 1;
  }
  return updated;
}

/** True once a tenant paid more than the rent on a charge that carries this month's utilities. */
export function utilitiesArePaid(ctx: Ctx, propertyId: number, period: Period): boolean {
  return listCharges(ctx.db, { propertyId, period: addPeriods(period, 1) }).some(
    (charge) => charge.services === "included" && charge.paid > charge.rent,
  );
}

// ── Payments ─────────────────────────────────────────────────────────────────

export interface PaymentInput {
  chargeId: number;
  paidOn: IsoDate;
  amount: number;
  method: PaymentMethod;
  reference: string;
}

export function registerPayment(ctx: Ctx, input: PaymentInput): void {
  inTransaction(ctx, (tx) => {
    const charge = listCharges(tx.db, { id: input.chargeId })[0];
    if (!charge) throw new RuleError("Ese cobro ya no existe.");
    if (input.paidOn > tx.today) throw new RuleError("La fecha del pago no puede ser futura.");
    if (charge.balance <= 0) throw new RuleError("Este cobro ya está al día.");
    if (input.amount > charge.balance) {
      throw new RuleError("El pago supera el saldo. Lo máximo que puedes registrar es {max}.", { max: { money: charge.balance } });
    }
    tx.db.insert(payments).values(input).run();
    logActivity(
      tx,
      "payment",
      {
        text: input.amount === charge.balance ? "Pago de {amount} de {name}, {month}" : "Abono de {amount} de {name}, {month}",
        params: { amount: { money: input.amount }, name: charge.tenantName, month: { month: charge.period } },
      },
      `/cobros/${charge.id}`,
    );
  });
}

export function voidPayment(ctx: Ctx, paymentId: number): void {
  inTransaction(ctx, (tx) => {
    const payment = tx.db.select().from(payments).where(eq(payments.id, paymentId)).get();
    if (!payment || payment.voidedOn) throw new RuleError("Ese pago ya estaba anulado.");
    tx.db.update(payments).set({ voidedOn: tx.today }).where(eq(payments.id, paymentId)).run();
    const charge = listCharges(tx.db, { id: payment.chargeId })[0]!;
    logActivity(tx, "payment", { text: "Pago anulado: {amount} de {name}", params: { amount: { money: payment.amount }, name: charge.tenantName } }, `/cobros/${charge.id}`);
  });
}

/** The WhatsApp text for one charge. The app only copies it, it never sends it. */
export function reminderText({ t, money }: I18n, charge: ChargeRow): string {
  return [
    t("Hola, {name}. Este es tu cobro de {month} en {place}:", {
      name: charge.tenantName.split(" ")[0]!,
      month: { month: charge.period },
      place: `${charge.propertyName}, ${charge.unitCode}`,
    }),
    `${t("Arriendo")}: ${money(charge.rent)}`,
    ...(charge.services === "included" ? [`${t("Servicios EPM de {month}", { month: { month: addPeriods(charge.period, -1) } })}: ${money(charge.utilities)}`] : []),
    ...(charge.paid > 0 ? [`${t("Pagado")}: ${money(charge.paid)}`] : []),
    `${t("Saldo")}: ${money(charge.balance)}`,
  ].join("\n");
}
