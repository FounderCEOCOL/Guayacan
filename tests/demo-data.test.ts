import { SQLiteTable, getTableConfig } from "drizzle-orm/sqlite-core";
import { is, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { epmBills, epmMailbox, properties } from "@/db/schema";
import { addPeriods, firstDay, periodOf } from "@/domain/dates";
import { increaseCap } from "@/domain/rent-increase";
import { allocationFor, missingReadings } from "@/features/billing";
import { listContracts } from "@/features/contracts";
import { dashboard } from "@/features/dashboard";
import { chargeItemsOf, listCharges } from "@/features/ledger";
import { listUnits } from "@/features/properties";
import { syncEpm } from "@/features/utilities";
import { demoCtx, emptyDb } from "./helpers";

describe("schema", () => {
  it("is the same in the SQL and in the code", () => {
    const db = emptyDb();
    const inSql = db.all<{ name: string }>(sql`select name from sqlite_master where type = 'table' and name not like 'sqlite_%'`).map((row) => row.name);
    const tables = Object.values(schema).flatMap((value) => (is(value, SQLiteTable) ? [getTableConfig(value)] : []));
    expect(tables.map((table) => table.name).sort()).toEqual(inSql.sort());
    for (const table of tables) {
      const columns = db.all<{ name: string; notnull: number; pk: number }>(sql.raw(`pragma table_info(${table.name})`));
      expect(columns.map((column) => `${column.name} ${column.notnull === 1 || column.pk === 1}`).sort(), table.name).toEqual(
        table.columns.map((column) => `${column.name} ${column.notNull}`).sort(),
      );
    }
  });
});

// The demo is rebuilt daily, so the story must hold on any day of any month.
describe.each(["2026-12-29", "2027-01-01", "2027-01-02", "2027-02-03", "2027-02-28", "2027-05-31", "2028-02-29"])("demo built on %s", (today) => {
  const ctx = demoCtx(today);
  const period = periodOf(today);
  const contracts = listContracts(ctx.db, today);
  const charges = listCharges(ctx.db);

  it("has nothing dated in the future", () => {
    const latest = ctx.db.get<Record<string, string>>(sql`select
      (select max(read_on) from readings) as reading, (select max(paid_on) from payments) as payment,
      (select max(happened_at) from activity) as activity, (select max(received_on) from epm_mailbox) as mail`)!;
    for (const [what, date] of Object.entries(latest)) expect(date.slice(0, 10) <= today, `${what} ${date}`).toBe(true);
    expect(charges.every((charge) => firstDay(charge.period) <= today)).toBe(true);
  });
  it("shows every situation a manager deals with", () => {
    const statuses = new Set(contracts.map((row) => row.status));
    for (const status of ["active", "expiring", "extended", "leaving", "ended"]) expect(statuses, status).toContain(status);
    const units = new Set(listUnits(ctx).map((row) => row.status));
    for (const status of ["rented", "ready", "repair"]) expect(units, status).toContain(status);
    expect(listCharges(ctx.db, { overdueOn: today }).length).toBeGreaterThan(0);
  });
  it("charges every live contract this month", () => {
    const live = contracts.filter((row) => !row.contract.moveOut && row.contract.moveIn <= today);
    const charged = new Set(charges.filter((charge) => charge.period === period).map((charge) => charge.contractId));
    expect(live.every((row) => charged.has(row.contract.id))).toBe(true);
  });
  it("never raises a housing rent above the legal cap", () => {
    for (const { contract, terms } of contracts) {
      for (const term of terms.slice(1)) if (contract.kind === "housing") expect(term.increasePct).toBeLessThanOrEqual(increaseCap(Number(term.startDate.slice(0, 4))).pct);
    }
  });
  it("splits every past bill to the peso, and the charges carry the same amounts", () => {
    const ended = new Map(contracts.map((row) => [row.contract.id, row.contract.moveOut]));
    let compared = 0;
    for (const bill of ctx.db.select().from(epmBills).all()) {
      const result = allocationFor(ctx, bill.propertyId, bill.period);
      if (!result) continue;
      expect(result.allocation.contracts.reduce((sum, part) => sum + part.total, 0) + result.allocation.owner.total).toBe(bill.total);
      expect(result.allocation.overMetered).toEqual([]);
      for (const part of result.allocation.contracts) {
        const next = addPeriods(bill.period, 1);
        const left = ended.get(part.contractId);
        if (left && periodOf(left) <= next) continue; // settled on the way out, with the last known rates
        const charge = charges.find((row) => row.contractId === part.contractId && row.period === next);
        if (!charge || charge.services !== "included") continue;
        expect(charge.utilities).toBe(part.total);
        compared += 1;
      }
    }
    expect(compared).toBeGreaterThan(200);
  });
  it("leaves the visitor one bill to import, one to set aside and one property to read", () => {
    const results = syncEpm(ctx);
    const imported = ctx.db.select().from(epmBills).all().find((bill) => results.some((result) => result.billId === bill.id))!;
    expect(results.map((result) => result.status).sort()).toEqual(["imported", "rejected"]);
    expect(ctx.db.select().from(epmMailbox).all().every((message) => message.status !== "pending")).toBe(true);
    expect(dashboard(ctx)).toBeTruthy();
    const waiting = ctx.db.select().from(properties).all().filter((property) => missingReadings(ctx, property.id, imported.period) > 0);
    expect(waiting.map((property) => property.id)).toEqual([imported.propertyId]);
  });
  it("adds up each charge from its lines", () => {
    for (const charge of charges.slice(0, 40)) expect(chargeItemsOf(ctx.db, charge.id).reduce((sum, item) => sum + item.amount, 0)).toBe(charge.total);
  });
});
