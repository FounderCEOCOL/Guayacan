import { and, asc, desc, eq, gte, lt, lte, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { chargeItems, charges, contracts, payments, properties, tenants, units } from "@/db/schema";
import { type IsoDate, type Period, diffDays } from "@/domain/dates";

/** "awaiting": all paid so far, but last month's utilities are not in yet. */
export type ChargeState = "paid" | "partial" | "pending" | "overdue" | "credit" | "awaiting";

export interface ChargeRow {
  id: number;
  period: Period;
  dueOn: IsoDate;
  services: "pending" | "included" | "none";
  isFinal: boolean;
  contractId: number;
  contractNumber: string;
  tenantId: number;
  tenantName: string;
  unitId: number;
  unitCode: string;
  propertyId: number;
  propertyName: string;
  rent: number;
  utilities: number;
  total: number;
  paid: number;
  balance: number;
}

export interface ChargeFilter {
  id?: number;
  period?: Period;
  from?: Period;
  to?: Period;
  contractId?: number;
  tenantId?: number;
  unitId?: number;
  propertyId?: number;
  overdueOn?: IsoDate;
}

/** Every amount owed or paid in the app comes from this one query. */
export function listCharges(db: Db, filter: ChargeFilter = {}): ChargeRow[] {
  const itemSum = (only: "rent" | "all") => sql<number>`(
    select coalesce(sum(i.amount), 0) from ${chargeItems} i
    where i.charge_id = ${charges.id} ${only === "rent" ? sql`and i.concept = 'rent'` : sql``}
  )`;
  const total = itemSum("all");
  const paidSum = sql<number>`(
    select coalesce(sum(p.amount), 0) from ${payments} p
    where p.charge_id = ${charges.id} and p.voided_on is null
  )`;
  const rows = db
    .select({
      id: charges.id,
      period: charges.period,
      dueOn: charges.dueOn,
      services: charges.services,
      isFinal: charges.isFinal,
      contractId: contracts.id,
      contractNumber: contracts.number,
      tenantId: tenants.id,
      tenantName: tenants.fullName,
      unitId: units.id,
      unitCode: units.code,
      propertyId: properties.id,
      propertyName: properties.name,
      rent: itemSum("rent"),
      total,
      paid: paidSum,
    })
    .from(charges)
    .innerJoin(contracts, eq(contracts.id, charges.contractId))
    .innerJoin(tenants, eq(tenants.id, contracts.tenantId))
    .innerJoin(units, eq(units.id, contracts.unitId))
    .innerJoin(properties, eq(properties.id, units.propertyId))
    .where(
      and(
        filter.id === undefined ? undefined : eq(charges.id, filter.id),
        filter.period === undefined ? undefined : eq(charges.period, filter.period),
        filter.from === undefined ? undefined : gte(charges.period, filter.from),
        filter.to === undefined ? undefined : lte(charges.period, filter.to),
        filter.contractId === undefined ? undefined : eq(contracts.id, filter.contractId),
        filter.tenantId === undefined ? undefined : eq(tenants.id, filter.tenantId),
        filter.unitId === undefined ? undefined : eq(units.id, filter.unitId),
        filter.propertyId === undefined ? undefined : eq(properties.id, filter.propertyId),
        filter.overdueOn === undefined
          ? undefined
          : and(lt(charges.dueOn, filter.overdueOn), sql`${total} > ${paidSum}`),
      ),
    )
    .orderBy(desc(charges.period), asc(properties.name), asc(units.code))
    .all();
  return rows.map((row) => ({ ...row, utilities: row.total - row.rent, balance: row.total - row.paid }));
}

export function chargeState(row: Pick<ChargeRow, "balance" | "paid" | "dueOn" | "services">, today: IsoDate): ChargeState {
  if (row.balance < 0) return "credit";
  if (row.balance === 0) return row.services === "pending" ? "awaiting" : "paid";
  if (row.dueOn < today) return "overdue";
  return row.paid > 0 ? "partial" : "pending";
}

export const daysLate = (dueOn: IsoDate, today: IsoDate): number => Math.max(0, diffDays(dueOn, today));

export function chargeItemsOf(db: Db, chargeId: number) {
  return db.select().from(chargeItems).where(eq(chargeItems.chargeId, chargeId)).orderBy(asc(chargeItems.id)).all();
}

export function paymentsOf(db: Db, chargeId: number) {
  return db.select().from(payments).where(eq(payments.chargeId, chargeId)).orderBy(asc(payments.paidOn), asc(payments.id)).all();
}
