import { type IsoDate, type Period, addPeriods, dateIn, firstDay, lastDay, minDate } from "@/domain/dates";
import { type EpmBill, type ServiceLine, withTotal } from "@/domain/epm-bill";
import type { Consumption } from "@/domain/allocation";
import type { PropertySeed } from "./portfolio";

/**
 * Bills for the demo. Rates are illustrative: the right order of magnitude for
 * Medellín, not EPM's published ones.
 */
const RATES = { energy: 846.35, water: 3412.8, sewer: 2986.4, gas: 2874.6 };
const FIXED_PER_UNIT = { water: 9_850, sewer: 5_210, gas: 4_630 };
const CLEANING_PER_UNIT = { 3: 24_300, 4: 28_900, 5: 41_700 };
const LIGHTING_PER_UNIT = { 3: 6_900, 4: 14_800, 5: 26_500 };
/** Subsidy (negative) or contribution (positive) by stratum. */
const ADJUSTMENT = {
  3: { energy: -0.15, water: -0.15, sewer: -0.15, gas: 0 },
  4: { energy: 0, water: 0, sewer: 0, gas: 0 },
  5: { energy: 0.2, water: 0.5, sewer: 0.5, gas: 0.2 },
};

export function buildBill(property: PropertySeed, period: Period, used: Consumption, today: IsoDate): EpmBill {
  const months = Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7)) - 2025 * 12;
  const growth = 1.0035 ** months;
  const line = (service: keyof typeof RATES, consumption: number, fixed: number): ServiceLine => {
    const unitRate = Math.round(RATES[service] * growth * 100) / 100;
    const variable = Math.round(consumption * unitRate);
    const adjustment = Math.round(variable * ADJUSTMENT[property.stratum][service]);
    return { consumption, unitRate, variable, adjustment, fixed: fixed * property.units.length };
  };
  const energy = Math.ceil(used.energy * (1 + property.common));
  const water = Math.ceil(used.water * (1 + property.common / 2));
  const gas = Math.ceil(used.gas * (property.openMonth ? 1.06 : 1));
  return withTotal({
    documentNumber: `DEMO-${property.epmContract}-${period.replace("-", "")}`,
    epmContract: property.epmContract,
    address: property.address,
    stratum: property.stratum,
    period,
    periodStart: firstDay(period),
    periodEnd: lastDay(period),
    issuedOn: minDate(dateIn(addPeriods(period, 1), 3), today),
    dueOn: dateIn(addPeriods(period, 2), 4),
    energy: line("energy", energy, 0),
    water: line("water", water, FIXED_PER_UNIT.water),
    sewer: line("sewer", water, FIXED_PER_UNIT.sewer),
    gas: line("gas", gas, FIXED_PER_UNIT.gas),
    cleaning: CLEANING_PER_UNIT[property.stratum] * property.units.length,
    lighting: LIGHTING_PER_UNIT[property.stratum] * property.units.length,
  });
}
