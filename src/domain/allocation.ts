/**
 * How one EPM bill, issued for a whole property, becomes what each tenant owes.
 *
 * - Metered services (energy, water, sewer, gas): the unit's own consumption at
 *   the bill's effective rate, subsidies and contributions included.
 * - Fixed charges, waste collection and street lighting: shared by days lived
 *   in. The days a unit stood empty are the owner's, never the neighbours'.
 * - What no unit consumed (common areas, leaks, vacant units) is the owner's.
 *
 * Tenants plus owner always add up to the bill, to the peso.
 */
export const METERED = ["energy", "water", "gas"] as const;
export type Service = (typeof METERED)[number];
export type Consumption = Record<Service, number>;

export interface BillCosts {
  energyKwh: number;
  energyCost: number;
  waterM3: number;
  waterCost: number;
  sewerCost: number;
  gasM3: number;
  gasCost: number;
  fixedCharges: number;
  cleaningCost: number;
  lightingCost: number;
}

export interface UnitUsage {
  unitId: number;
  occupants: { contractId: number; days: number; consumption: Consumption }[];
}

export interface Rates {
  energy: number;
  water: number;
  sewer: number;
  gas: number;
}

export interface Share {
  energy: number;
  water: number;
  sewer: number;
  gas: number;
  fixed: number;
  cleaning: number;
  lighting: number;
}

export interface ContractShare {
  contractId: number;
  unitId: number;
  days: number;
  consumption: Consumption;
  share: Share;
  total: number;
}

export interface Allocation {
  rates: Rates;
  contracts: ContractShare[];
  owner: { share: Share; total: number; consumption: Consumption };
  total: number;
  /** Services whose unit meters add up to more than the bill: a reading to check. */
  overMetered: Service[];
}

export const shareTotal = (share: Share): number => Object.values(share).reduce((sum, value) => sum + value, 0);

/** Splits a whole amount of pesos by weight; the parts always add up to it. */
export function splitByWeight(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (total * weight) / sum);
  const parts = exact.map(Math.floor);
  const missing = total - parts.reduce((a, b) => a + b, 0);
  exact
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index)
    .slice(0, missing)
    .forEach(({ index }) => (parts[index]! += 1));
  return parts;
}

const round3 = (value: number) => Math.round(value * 1000) / 1000;

export function allocateBill(bill: BillCosts, units: UnitUsage[], daysInMonth: number): Allocation {
  const occupants = units.flatMap((unit) => unit.occupants.map((occupant) => ({ ...occupant, unitId: unit.unitId })));
  const vacantDays = units.reduce(
    (sum, unit) => sum + Math.max(0, daysInMonth - unit.occupants.reduce((days, o) => days + o.days, 0)),
    0,
  );

  const billed: Consumption = { energy: bill.energyKwh, water: bill.waterM3, gas: bill.gasM3 };
  const metered = (service: Service) => round3(occupants.reduce((sum, o) => sum + o.consumption[service], 0));
  const overMetered = METERED.filter((service) => metered(service) > billed[service]);
  // When the unit meters add up to more than the bill, the cost is spread over
  // what they read: tenants never pay more than EPM charged.
  const rate = (service: Service, cost: number) => {
    const base = Math.max(billed[service], metered(service));
    return base > 0 ? cost / base : 0;
  };
  const rates: Rates = {
    energy: rate("energy", bill.energyCost),
    water: rate("water", bill.waterCost),
    sewer: rate("water", bill.sewerCost),
    gas: rate("gas", bill.gasCost),
  };

  const weights = [...occupants.map((o) => o.days), vacantDays];
  const fixed = splitByWeight(bill.fixedCharges, weights);
  const cleaning = splitByWeight(bill.cleaningCost, weights);
  const lighting = splitByWeight(bill.lightingCost, weights);

  // Rounding every unit to whole pesos could pass the bill by a peso or two;
  // the last tenant absorbs it so the owner's part is never negative.
  const remaining = { energy: bill.energyCost, water: bill.waterCost, sewer: bill.sewerCost, gas: bill.gasCost };
  const take = (key: keyof Rates, consumption: number) => {
    const amount = Math.min(Math.round(consumption * rates[key]), remaining[key]);
    remaining[key] -= amount;
    return amount;
  };

  const contracts = occupants.map((occupant, index): ContractShare => {
    const share: Share = {
      energy: take("energy", occupant.consumption.energy),
      water: take("water", occupant.consumption.water),
      sewer: take("sewer", occupant.consumption.water),
      gas: take("gas", occupant.consumption.gas),
      fixed: fixed[index]!,
      cleaning: cleaning[index]!,
      lighting: lighting[index]!,
    };
    return { ...occupant, share, total: shareTotal(share) };
  });

  const ownerShare: Share = {
    ...remaining,
    fixed: fixed.at(-1)!,
    cleaning: cleaning.at(-1)!,
    lighting: lighting.at(-1)!,
  };
  return {
    rates,
    contracts,
    owner: {
      share: ownerShare,
      total: shareTotal(ownerShare),
      consumption: {
        energy: round3(Math.max(0, billed.energy - metered("energy"))),
        water: round3(Math.max(0, billed.water - metered("water"))),
        gas: round3(Math.max(0, billed.gas - metered("gas"))),
      },
    },
    total: contracts.reduce((sum, c) => sum + c.total, 0) + shareTotal(ownerShare),
    overMetered,
  };
}
