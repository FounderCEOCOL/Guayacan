import { describe, expect, it } from "vitest";
import { type BillCosts, type UnitUsage, allocateBill, shareTotal, splitByWeight } from "@/domain/allocation";
import { addDays, addMonths, addPeriods, dateIn, daysInPeriod, endOfTerm, isIsoDate, lastDay, todayInBogota } from "@/domain/dates";
import { occupiedDays, rentDays, rentForPeriod } from "@/domain/proration";
import { increaseCap, increasePct, maxRent } from "@/domain/rent-increase";

describe("dates", () => {
  it("uses the day it is in Bogotá, not in UTC", () => {
    expect(todayInBogota(new Date("2026-12-30T03:00:00Z"))).toBe("2026-12-29");
    expect(todayInBogota(new Date("2026-12-30T06:00:00Z"))).toBe("2026-12-30");
  });
  it("keeps month arithmetic inside the month", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2027-11-30", 3)).toBe("2028-02-29");
    expect(dateIn("2026-02", 30)).toBe("2026-02-28");
    expect(addPeriods("2026-01", -1)).toBe("2025-12");
    expect(endOfTerm("2026-01-23", 12)).toBe("2027-01-22");
  });
  it("refuses days that do not exist", () => {
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("30/02/2026")).toBe(false);
    expect(isIsoDate("2028-02-29")).toBe(true);
  });
});

describe("rent by days", () => {
  it.each(["2026-02", "2028-02", "2026-04", "2026-08"])("the parts of %s always add up to 30", (period) => {
    for (let day = 1; day < daysInPeriod(period); day += 1) {
      const cut = dateIn(period, day);
      expect(rentDays(period, `${period}-01`, cut) + rentDays(period, addDays(cut, 1), null)).toBe(30);
    }
  });
  it("charges entry and exit months by the days lived in", () => {
    const term = [{ startDate: "2026-03-16", endDate: "2027-03-15", monthlyRent: 1_500_000 }];
    expect(rentForPeriod("2026-03", { moveIn: "2026-03-16", moveOut: null }, term)).toMatchObject({ days: 15, amount: 750_000 });
    expect(rentForPeriod("2026-06", { moveIn: "2026-03-16", moveOut: "2026-06-10" }, term)).toMatchObject({ days: 10, amount: 500_000 });
    expect(rentForPeriod("2026-07", { moveIn: "2026-03-16", moveOut: "2026-06-10" }, term)).toMatchObject({ days: 0, amount: 0 });
  });
  it("splits a month where the rent changes", () => {
    const terms = [
      { startDate: "2025-01-23", endDate: "2026-01-22", monthlyRent: 2_380_000 },
      { startDate: "2026-01-23", endDate: "2027-01-22", monthlyRent: 2_501_000 },
    ];
    const rent = rentForPeriod("2026-01", { moveIn: "2025-01-23", moveOut: null }, terms);
    expect(rent.parts.map((part) => part.days)).toEqual([22, 8]);
    expect(rent.amount).toBe(Math.round((2_380_000 * 22) / 30) + Math.round((2_501_000 * 8) / 30));
  });
  it("keeps charging the old rent in the gap before a late renewal", () => {
    const terms = [
      { startDate: "2025-01-01", endDate: "2025-12-31", monthlyRent: 900_000 },
      { startDate: "2026-03-01", endDate: "2027-02-28", monthlyRent: 940_000 },
    ];
    const stay = { moveIn: "2025-01-01", moveOut: null };
    expect(rentForPeriod("2026-02", stay, terms).amount).toBe(900_000);
    expect(rentForPeriod("2026-03", stay, terms).amount).toBe(940_000);
  });
  it("counts real days for the shared charges", () => {
    expect(occupiedDays("2026-02", { moveIn: "2026-02-10", moveOut: null })).toBe(19);
    expect(occupiedDays("2026-08", { moveIn: "2020-01-01", moveOut: null })).toBe(31);
  });
});

describe("bill split", () => {
  const bill: BillCosts = {
    energyKwh: 500, energyCost: 458_333, waterM3: 40, waterCost: 148_111, sewerCost: 129_777, gasM3: 30, gasCost: 93_457,
    fixedCharges: 78_760, cleaningCost: 115_600, lightingCost: 59_201,
  };
  const total = Object.entries(bill).reduce((sum, [key, value]) => sum + (/Cost|Charges/.test(key) ? value : 0), 0);
  const usage = (energy: number) => ({ energy, water: energy / 13, gas: energy / 17 });

  it("splits any amount without losing a peso", () => {
    expect(splitByWeight(100, [1, 1, 1]).reduce((a, b) => a + b)).toBe(100);
    expect(splitByWeight(7, [0, 0])).toEqual([0, 0]);
  });
  it("adds up to the bill with vacancies and a mid-month change of tenant", () => {
    const units: UnitUsage[] = [
      { unitId: 1, occupants: [{ contractId: 1, days: 30, consumption: usage(133) }] },
      { unitId: 2, occupants: [{ contractId: 2, days: 11, consumption: usage(41) }, { contractId: 3, days: 14, consumption: usage(77) }] },
      { unitId: 3, occupants: [] },
    ];
    const result = allocateBill(bill, units, 30);
    expect(result.contracts.reduce((sum, part) => sum + part.total, 0) + result.owner.total).toBe(total);
    for (const part of result.contracts) expect(part.total).toBe(shareTotal(part.share));
    expect(result.overMetered).toEqual([]);
    // The empty unit's part of the fixed charges stays with the owner.
    expect(result.owner.share.cleaning).toBeGreaterThan(115_600 / 3 - 2);
  });
  it("never charges tenants more than the bill when the meters add up to more", () => {
    const units: UnitUsage[] = [1, 2].map((id) => ({ unitId: id, occupants: [{ contractId: id, days: 30, consumption: { energy: 400, water: 5, gas: 5 } }] }));
    const result = allocateBill(bill, units, 30);
    expect(result.overMetered).toEqual(["energy"]);
    expect(result.contracts.reduce((sum, part) => sum + part.share.energy, 0)).toBe(bill.energyCost);
    expect(result.owner.share.energy).toBe(0);
  });
  it("charges the same for the same use, whoever the neighbours are", () => {
    const one = allocateBill(bill, [{ unitId: 1, occupants: [{ contractId: 1, days: 30, consumption: usage(100) }] }, { unitId: 2, occupants: [] }], 30);
    const two = allocateBill(bill, [{ unitId: 1, occupants: [{ contractId: 1, days: 30, consumption: usage(100) }] }, { unitId: 2, occupants: [{ contractId: 2, days: 30, consumption: usage(150) }] }], 30);
    expect(one.contracts[0]!.share.energy).toBe(two.contracts[0]!.share.energy);
  });
});

describe("legal cap on rent increases", () => {
  it("is last calendar year's inflation", () => {
    expect(increaseCap(2026)).toMatchObject({ pct: 5.1, year: 2025 });
    expect(increaseCap(2025)).toMatchObject({ pct: 5.2, year: 2024 });
  });
  it("never rounds above the cap", () => {
    for (const rent of [780_000, 1_146_000, 2_380_333]) expect(increasePct(rent, maxRent(rent, 5.1))).toBeLessThanOrEqual(5.1);
  });
  it("says so when the figure is not published yet", () => {
    expect(increaseCap(2099).isCurrent).toBe(false);
  });
  it("covers the end of a period in every month", () => {
    expect(lastDay("2026-02")).toBe("2026-02-28");
  });
});
