import { and, asc, eq, gt, inArray, lte, ne, sql } from "drizzle-orm";
import { charges, contracts, epmBills, epmMailbox, meters, properties, readings, units } from "@/db/schema";
import type { Service } from "@/domain/allocation";
import { type Period, addPeriods, lastDay, periodOf } from "@/domain/dates";
import { EpmBillError, billCosts, parseEpmBill } from "@/domain/epm-bill";
import { SERVICE } from "@/lib/format";
import type { Message, Params, Text } from "@/lib/i18n";
import { billOf, missingReadings, refreshUtilities, utilitiesArePaid } from "./billing";
import { type Ctx, RuleError, inTransaction, logActivity } from "./context";

// ── Bills from the mailbox ───────────────────────────────────────────────────

export interface SyncResult {
  messageId: number;
  subject: string;
  status: "imported" | "rejected";
  detail: Message;
  billId: number | null;
}

/**
 * Reads the bills waiting in the mailbox. Each one is parsed, checked against
 * its own printed total and matched to a property by its EPM contract number.
 * One bad bill is set aside with its reason and never stops the others.
 */
export function syncEpm(ctx: Ctx): SyncResult[] {
  const pending = ctx.db
    .select()
    .from(epmMailbox)
    .where(and(eq(epmMailbox.status, "pending"), lte(epmMailbox.receivedOn, ctx.today)))
    .orderBy(asc(epmMailbox.id))
    .all();
  return pending.map((message) => {
    let outcome: Pick<SyncResult, "status" | "detail" | "billId">;
    try {
      const bill = inTransaction(ctx, (tx) => importBill(tx, message.body));
      outcome = { status: "imported", detail: bill.detail, billId: bill.id };
    } catch (error) {
      if (!(error instanceof EpmBillError)) throw error;
      outcome = { status: "rejected", detail: error.said, billId: null };
    }
    ctx.db.update(epmMailbox).set({ status: outcome.status, detail: outcome.detail }).where(eq(epmMailbox.id, message.id)).run();
    return { messageId: message.id, subject: message.subject, ...outcome };
  });
}

function importBill(ctx: Ctx, rawText: string): { id: number; detail: Message } {
  const bill = parseEpmBill(rawText);
  const property = ctx.db.select().from(properties).where(eq(properties.epmContract, bill.epmContract)).get();
  if (!property) throw new EpmBillError("El contrato EPM {number} no es de ningún inmueble registrado", { number: bill.epmContract });
  if (billOf(ctx, property.id, bill.period)) throw new EpmBillError("La factura de {month} de {name} ya estaba registrada", { month: { month: bill.period }, name: property.name });
  const { id } = ctx.db
    .insert(epmBills)
    .values({
      propertyId: property.id,
      period: bill.period,
      documentNumber: bill.documentNumber,
      issuedOn: bill.issuedOn,
      dueOn: bill.dueOn,
      ...billCosts(bill),
      total: bill.total,
      rawText,
    })
    .returning({ id: epmBills.id })
    .get();
  const updated = refreshUtilities(ctx, property.id, bill.period);
  const params: Params = { name: property.name, month: { month: bill.period }, amount: { money: bill.total } };
  logActivity(
    ctx,
    "utilities",
    { text: updated > 0 ? "Factura EPM importada. {name}, {month}: {amount}. Servicios repartidos" : "Factura EPM importada. {name}, {month}: {amount}", params },
    `/servicios/${id}`,
  );
  return { id, detail: { text: "{name}, {month}: {amount}", params } };
}

export function markBillPaid(ctx: Ctx, billId: number): void {
  const bill = ctx.db.select().from(epmBills).where(eq(epmBills.id, billId)).get();
  if (!bill || bill.paidOn) throw new RuleError("Esa factura ya estaba pagada.");
  ctx.db.update(epmBills).set({ paidOn: ctx.today }).where(eq(epmBills.id, billId)).run();
  const property = ctx.db.select().from(properties).where(eq(properties.id, bill.propertyId)).get()!;
  logActivity(ctx, "utilities", { text: "Factura EPM pagada: {name}, {amount}", params: { name: property.name, amount: { money: bill.total } } }, `/servicios/${billId}`);
}

// ── Monthly readings ─────────────────────────────────────────────────────────

export interface SheetMeter {
  meterId: number;
  service: Service;
  serial: string;
  previous: number;
  value: number | null;
  /** Average of the last six months, to spot a mistyped reading. */
  average: number;
}

export interface SheetRow {
  unitId: number;
  unitCode: string;
  tenantName: string | null;
  meters: SheetMeter[];
}

export function readingSheet(ctx: Ctx, propertyId: number, period: Period): SheetRow[] {
  const end = lastDay(period);
  // One query for the whole property; the rest is sorting it out by meter.
  const log = ctx.db
    .select({ unit: { id: units.id, code: units.code }, meter: meters, reading: readings })
    .from(readings)
    .innerJoin(meters, eq(meters.id, readings.meterId))
    .innerJoin(units, eq(units.id, meters.unitId))
    .where(and(eq(units.propertyId, propertyId), lte(readings.readOn, end)))
    .orderBy(asc(units.id), asc(meters.id), asc(readings.readOn), asc(readings.id))
    .all();
  const byMeter = new Map<number, typeof log>();
  for (const entry of log) byMeter.set(entry.meter.id, [...(byMeter.get(entry.meter.id) ?? []), entry]);

  const sheet = new Map<number, SheetRow>();
  for (const entries of byMeter.values()) {
    const { unit, meter } = entries[0]!;
    const isThisMonth = (r: typeof readings.$inferSelect) => r.kind === "monthly" && r.period === period;
    const before = entries.map((entry) => entry.reading).filter((reading) => !isThisMonth(reading));
    const usedBy = new Map<Period, number>();
    for (const reading of before) {
      if (reading.kind === "initial" || reading.period === period) continue;
      usedBy.set(reading.period, (usedBy.get(reading.period) ?? 0) + reading.value - reading.previousValue);
    }
    const recent = [...usedBy.values()].slice(-6);
    const row = sheet.get(unit.id) ?? {
      unitId: unit.id,
      unitCode: unit.code,
      tenantName: occupantOn(ctx, unit.id, end)?.name ?? null,
      meters: [],
    };
    row.meters.push({
      meterId: meter.id,
      service: meter.service,
      serial: meter.serial,
      previous: before.at(-1)!.value,
      value: entries.find((entry) => isThisMonth(entry.reading))?.reading.value ?? null,
      average: recent.length ? Math.round((recent.reduce((sum, used) => sum + used, 0) / recent.length) * 10) / 10 : 0,
    });
    sheet.set(unit.id, row);
  }
  return [...sheet.values()];
}

function occupantOn(ctx: Ctx, unitId: number, date: string): { id: number; name: string } | undefined {
  return ctx.db
    .select({ id: contracts.id, name: sql<string>`(select full_name from tenants where tenants.id = ${contracts.tenantId})` })
    .from(contracts)
    .where(and(eq(contracts.unitId, unitId), lte(contracts.moveIn, date), sql`(${contracts.moveOut} is null or ${contracts.moveOut} >= ${date})`))
    .get();
}

/** Why the month's readings cannot change any more, or null when they can. */
export function readingsLock(ctx: Ctx, propertyId: number, period: Period): Text | null {
  if (period !== addPeriods(periodOf(ctx.today), -1)) return "Solo se editan las lecturas del último mes cerrado.";
  const later = ctx.db
    .select({ id: readings.id })
    .from(readings)
    .innerJoin(meters, eq(meters.id, readings.meterId))
    .innerJoin(units, eq(units.id, meters.unitId))
    .where(and(eq(units.propertyId, propertyId), gt(readings.readOn, lastDay(period)), ne(readings.kind, "initial")))
    .get();
  if (later) return "Ya hubo una entrada o una salida con lecturas posteriores.";
  if (utilitiesArePaid(ctx, propertyId, period)) return "Un inquilino ya pagó con estas lecturas.";
  return null;
}

export function saveReadings(ctx: Ctx, propertyId: number, period: Period, values: Record<number, number>): number {
  return inTransaction(ctx, (tx) => {
    const lock = readingsLock(tx, propertyId, period);
    if (lock) throw new RuleError(lock);
    const end = lastDay(period);
    const rows = readingSheet(tx, propertyId, period).flatMap((row) => {
      const contractId = occupantOn(tx, row.unitId, end)?.id ?? null;
      return row.meters.map((meter) => {
        const value = values[meter.meterId];
        const params: Params = { service: { lower: SERVICE[meter.service] }, unit: row.unitCode, previous: { quantity: meter.previous } };
        if (value === undefined || !Number.isFinite(value)) throw new RuleError("Falta la lectura de {service} de {unit}.", params);
        if (value < meter.previous) {
          throw new RuleError("La lectura de {service} de {unit} es menor que la anterior ({previous}). Revisa si hay un número de más o de menos.", params);
        }
        return { meterId: meter.meterId, period, readOn: end, kind: "monthly" as const, previousValue: meter.previous, value, contractId };
      });
    });
    if (rows.length === 0) throw new RuleError("Este inmueble no tenía contadores ese mes.");
    const ids = rows.map((row) => row.meterId);
    tx.db.delete(readings).where(and(inArray(readings.meterId, ids), eq(readings.period, period), eq(readings.kind, "monthly"))).run();
    tx.db.insert(readings).values(rows).run();
    const updated = refreshUtilities(tx, propertyId, period);
    const property = tx.db.select().from(properties).where(eq(properties.id, propertyId)).get()!;
    logActivity(tx, "utilities", { text: "Lecturas de {month} guardadas en {name}", params: { month: { month: period }, name: property.name } }, `/servicios/lecturas?inmueble=${propertyId}&mes=${period}`);
    return updated;
  });
}

// ── Month overview ───────────────────────────────────────────────────────────

export interface UtilityStatus {
  property: typeof properties.$inferSelect;
  bill: typeof epmBills.$inferSelect | null;
  missing: number;
  /** Tenants charged with this month's utilities, out of those who should be. */
  charged: number;
  chargeable: number;
}

export function utilitiesOverview(ctx: Ctx, period: Period): UtilityStatus[] {
  return ctx.db
    .select()
    .from(properties)
    .orderBy(asc(properties.name))
    .all()
    .map((property) => {
      const next = ctx.db
        .select({ services: charges.services })
        .from(charges)
        .innerJoin(contracts, eq(contracts.id, charges.contractId))
        .innerJoin(units, eq(units.id, contracts.unitId))
        .where(and(eq(units.propertyId, property.id), eq(charges.period, addPeriods(period, 1)), ne(charges.services, "none")))
        .all();
      return {
        property,
        bill: billOf(ctx, property.id, period) ?? null,
        missing: missingReadings(ctx, property.id, period),
        charged: next.filter((row) => row.services === "included").length,
        chargeable: next.length,
      };
    });
}

export const pendingMail = (ctx: Ctx): number =>
  ctx.db.select({ n: sql<number>`count(*)` }).from(epmMailbox).where(and(eq(epmMailbox.status, "pending"), lte(epmMailbox.receivedOn, ctx.today))).get()!.n;

/** The unit's use by month, whoever lived there. */
export function unitConsumption(ctx: Ctx, unitId: number, from: Period, to: Period): ({ period: Period } & Record<Service, number>)[] {
  const rows = ctx.db
    .select({ period: readings.period, service: meters.service, used: sql<number>`sum(${readings.value} - ${readings.previousValue})` })
    .from(readings)
    .innerJoin(meters, eq(meters.id, readings.meterId))
    .where(and(eq(meters.unitId, unitId), sql`${readings.period} between ${from} and ${to}`))
    .groupBy(readings.period, meters.service)
    .all();
  const months = [];
  for (let period = from; period <= to; period = addPeriods(period, 1)) {
    const used = (service: Service) => Math.round((rows.find((row) => row.period === period && row.service === service)?.used ?? 0) * 10) / 10;
    months.push({ period, energy: used("energy"), water: used("water"), gas: used("gas") });
  }
  return months;
}
