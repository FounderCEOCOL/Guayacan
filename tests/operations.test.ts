import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { contracts, properties } from "@/db/schema";
import { addDays, addMonths, addPeriods, dateIn, endOfTerm, periodOf } from "@/domain/dates";
import { LATE_UTILITIES_DAYS, registerPayment, voidPayment } from "@/features/billing";
import { type Ctx, RuleError, dryRun } from "@/features/context";
import { type NewContract, cancelNotice, createContract, createTenant, listContracts, markUnitReady, metersOf, registerExit, registerNotice, renewContract, renewalTerms } from "@/features/contracts";
import { chargeState, listCharges, paymentsOf } from "@/features/ledger";
import { createProperty, createUnit, listUnits } from "@/features/properties";
import { readingSheet, readingsLock, saveReadings, syncEpm } from "@/features/utilities";
import { demoCtx } from "./helpers";

const today = "2026-12-29";
let ctx: Ctx;
beforeEach(() => {
  ctx = demoCtx(today);
});

const byStatus = (status: string) => listContracts(ctx.db, today).filter((row) => row.status === status);
const person = { fullName: "Lucía Prueba", documentNumber: "9912345678", phone: "300 000 0000", email: "lucia@example.com", occupation: "" };
const readyUnit = () => listUnits(ctx).find((row) => row.status === "ready")!.unit;
const plusReadings = (unitId: number, extra: number) => Object.fromEntries(metersOf(ctx.db, unitId).map((meter) => [meter.meterId, Math.round((meter.lastValue + extra) * 10) / 10]));
const contractFor = (unitId: number, tenantId: number, change: Partial<NewContract> = {}): NewContract => ({
  unitId, tenantId, moveIn: today, months: 12, monthlyRent: 1_500_000, dueDay: 5, occupants: 2, guarantee: "cosigner", guaranteeDetail: "Pedro Prueba", depositAmount: 0, entryReadings: plusReadings(unitId, 0), ...change,
});

describe("utilities of the month", () => {
  const property = () => ctx.db.select().from(properties).where(eq(properties.name, "Balcones de Belén")).get()!.id;
  const typed = (extra = 0) => Object.fromEntries(readingSheet(ctx, property(), "2026-11").flatMap((row) => row.meters.map((meter) => [meter.meterId, Math.round((meter.previous + meter.average + extra) * 10) / 10])));

  it("reach the charges once both the bill and the readings are in, in any order", () => {
    const included = () => listCharges(ctx.db, { propertyId: property(), period: "2026-12" }).filter((charge) => charge.services === "included").length;
    expect(saveReadings(ctx, property(), "2026-11", typed())).toBe(0);
    expect(included()).toBe(0);
    syncEpm(ctx);
    expect(included()).toBe(4);
  });
  it("give extra days to who had the rent paid", () => {
    syncEpm(ctx);
    saveReadings(ctx, property(), "2026-11", typed());
    for (const charge of listCharges(ctx.db, { propertyId: property(), period: "2026-12" })) {
      expect(charge.dueOn).toBe(addDays(today, LATE_UTILITIES_DAYS));
      expect(chargeState(charge, today)).toBe("partial");
    }
  });
  it("refuse a reading below the previous one, and save nothing", () => {
    const values = typed();
    values[Number(Object.keys(values)[0])] = 1;
    expect(() => saveReadings(ctx, property(), "2026-11", values)).toThrow(RuleError);
    expect(readingSheet(ctx, property(), "2026-11").every((row) => row.meters.every((meter) => meter.value === null))).toBe(true);
  });
  it("lock the readings once someone paid with them", () => {
    syncEpm(ctx);
    saveReadings(ctx, property(), "2026-11", typed());
    expect(readingsLock(ctx, property(), "2026-11")).toBeNull();
    const charge = listCharges(ctx.db, { propertyId: property(), period: "2026-12" })[0]!;
    registerPayment(ctx, { chargeId: charge.id, paidOn: today, amount: charge.balance, method: "pse", reference: "" });
    expect(readingsLock(ctx, property(), "2026-11")).not.toBeNull();
    expect(() => saveReadings(ctx, property(), "2026-11", typed(1))).toThrow(RuleError);
  });
});

describe("payments", () => {
  it("accept part of the balance, never more, and can be voided", () => {
    const charge = listCharges(ctx.db, { overdueOn: today })[0]!;
    const pay = (amount: number, paidOn = today) => registerPayment(ctx, { chargeId: charge.id, paidOn, amount, method: "cash", reference: "" });
    expect(() => pay(charge.balance + 1)).toThrow(RuleError);
    expect(() => pay(1_000, addDays(today, 1))).toThrow(RuleError);
    pay(100_000);
    expect(listCharges(ctx.db, { id: charge.id })[0]!.balance).toBe(charge.balance - 100_000);
    const payment = paymentsOf(ctx.db, charge.id).find((row) => row.amount === 100_000)!;
    voidPayment(ctx, payment.id);
    expect(listCharges(ctx.db, { id: charge.id })[0]!.balance).toBe(charge.balance);
    expect(() => voidPayment(ctx, payment.id)).toThrow(RuleError);
  });
});

describe("a new contract", () => {
  it("charges the entry month by days and takes the unit off the market", () => {
    const unit = readyUnit();
    const id = createContract(ctx, contractFor(unit.id, createTenant(ctx, person)));
    expect(listCharges(ctx.db, { contractId: id })).toMatchObject([{ period: "2026-12", rent: 100_000, services: "none", dueOn: today }]);
    expect(listContracts(ctx.db, today, { id })[0]!.terms[0]!.endDate).toBe(endOfTerm(today, 12));
    expect(listUnits(ctx).find((row) => row.unit.id === unit.id)!.status).toBe("rented");
    expect(() => createContract(ctx, contractFor(unit.id, createTenant(ctx, { ...person, documentNumber: "9912345679" })))).toThrow(RuleError);
  });
  it("cannot take a cash deposit for housing, not even straight in the database", () => {
    const unit = readyUnit();
    const tenantId = createTenant(ctx, person);
    expect(() => createContract(ctx, contractFor(unit.id, tenantId, { guarantee: "deposit", depositAmount: 1_500_000 }))).toThrow(RuleError);
    const id = createContract(ctx, contractFor(unit.id, tenantId));
    expect(() => ctx.db.update(contracts).set({ depositAmount: 1 }).where(eq(contracts.id, id)).run()).toThrow();
  });
  it("cannot start with a meter reading below the last one", () => {
    const unit = readyUnit();
    expect(() => createContract(ctx, contractFor(unit.id, createTenant(ctx, person), { entryReadings: plusReadings(unit.id, -1) }))).toThrow(RuleError);
  });
  it("refuses a repeated document", () => {
    createTenant(ctx, person);
    expect(() => createTenant(ctx, person)).toThrow(RuleError);
  });
});

describe("renewal and notice", () => {
  it("cap a housing renewal at the CPI and start it the day after", () => {
    const row = byStatus("expiring").find((item) => item.contract.kind === "housing")!;
    const offer = renewalTerms(row, today)!;
    expect(() => renewContract(ctx, row.contract.id, { months: 12, monthlyRent: offer.maxRent! + 1 })).toThrow(RuleError);
    renewContract(ctx, row.contract.id, { months: 12, monthlyRent: offer.maxRent! });
    const after = listContracts(ctx.db, today, { id: row.contract.id })[0]!;
    expect(after.terms.at(-1)).toMatchObject({ startDate: offer.startDate, monthlyRent: offer.maxRent });
    expect(after.current.monthlyRent).toBe(row.current.monthlyRent);
    expect(renewalTerms(after, today)).toBeNull();
  });
  it("mark who is leaving, and can be undone", () => {
    const row = byStatus("active")[0]!;
    registerNotice(ctx, row.contract.id, { plannedMoveOut: addMonths(today, 3), reason: "Viaje" });
    expect(listContracts(ctx.db, today, { id: row.contract.id })[0]!.status).toBe("leaving");
    cancelNotice(ctx, row.contract.id);
    expect(listContracts(ctx.db, today, { id: row.contract.id })[0]!.status).toBe("active");
  });
});

describe("move-out", () => {
  const leaving = () => byStatus("leaving")[0]!;
  const input = (unitId: number) => ({ moveOut: today, reason: "Se muda", readings: plusReadings(unitId, 9) });

  it("saves exactly what the preview showed", () => {
    const { contract } = leaving();
    const preview = dryRun(ctx, (tx) => registerExit(tx, contract.id, input(contract.unitId)));
    expect(listContracts(ctx.db, today, { id: contract.id })[0]!.contract.moveOut).toBeNull();
    const real = registerExit(ctx, contract.id, input(contract.unitId));
    const lines = (settlement: typeof real) => settlement.items.map(({ concept, period, amount }) => ({ concept, period, amount }));
    expect(real.balance).toBe(preview.balance);
    expect(lines(real)).toEqual(lines(preview));
    expect(real.estimatedUtilities).toBeGreaterThan(0);
  });
  it("closes the account: the bill that comes later does not reopen it", () => {
    const { contract, property } = leaving();
    const { chargeId } = registerExit(ctx, contract.id, input(contract.unitId));
    const before = listCharges(ctx.db, { id: chargeId })[0]!;
    expect(before).toMatchObject({ isFinal: true, dueOn: today });
    const next = { ...ctx, today: dateIn(addPeriods(periodOf(today), 1), 5) };
    saveReadings(next, property.id, periodOf(today), Object.fromEntries(readingSheet(next, property.id, periodOf(today)).flatMap((row) => row.meters.map((meter) => [meter.meterId, meter.previous + 20]))));
    expect(listCharges(ctx.db, { id: chargeId })[0]).toEqual(before);
  });
  it("sends the unit to repair, then back to the market for the next tenant", () => {
    const { contract } = leaving();
    registerExit(ctx, contract.id, input(contract.unitId));
    const status = () => listUnits(ctx).find((row) => row.unit.id === contract.unitId)!.status;
    expect(status()).toBe("repair");
    markUnitReady(ctx, contract.unitId);
    expect(status()).toBe("ready");
    createContract(ctx, contractFor(contract.unitId, createTenant(ctx, person)));
    expect(status()).toBe("rented");
  });
  it("cannot be dated in the future or repeated", () => {
    const { contract } = leaving();
    expect(() => registerExit(ctx, contract.id, { ...input(contract.unitId), moveOut: addDays(today, 1) })).toThrow(RuleError);
    registerExit(ctx, contract.id, input(contract.unitId));
    expect(() => registerExit(ctx, contract.id, input(contract.unitId))).toThrow(RuleError);
  });
});

describe("properties", () => {
  it("can grow: a new property, its unit and its first tenant", () => {
    const propertyId = createProperty(ctx, { name: "Casa Prueba", address: "Calle 1 # 2-3", neighborhood: "Prado", commune: "Comuna 10", stratum: 4, epmContract: "9900777" });
    const unitId = createUnit(ctx, { propertyId, code: "101", kind: "apartment", areaM2: 50, bedrooms: 2, listRent: 1_200_000, initial: { energy: 100, water: 10, gas: 5 } });
    const id = createContract(ctx, contractFor(unitId, createTenant(ctx, person)));
    expect(listContracts(ctx.db, today, { id })).toHaveLength(1);
  });
});
