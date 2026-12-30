/**
 * Yearly rent increase. For housing, Law 820 of 2003 (art. 20) caps it at the
 * consumer price index of the previous calendar year, once every 12 months.
 * Commercial leases are free to agree their own increase.
 */
export type LeaseKind = "housing" | "commercial";

/** Yearly CPI published by DANE, in percent. Add the new year every January. */
export const CPI_BY_YEAR: Record<number, number> = { 2022: 13.12, 2023: 9.28, 2024: 5.2, 2025: 5.1 };

export interface IncreaseCap {
  pct: number;
  /** Year of the index used. */
  year: number;
  /** False when last year's index is not loaded yet and an older one stands in. */
  isCurrent: boolean;
}

export function increaseCap(renewalYear: number): IncreaseCap {
  const wanted = renewalYear - 1;
  const year = CPI_BY_YEAR[wanted] !== undefined ? wanted : Math.max(...Object.keys(CPI_BY_YEAR).map(Number));
  return { pct: CPI_BY_YEAR[year]!, year, isCurrent: year === wanted };
}

export const maxRent = (currentRent: number, capPct: number): number =>
  Math.floor((currentRent * (100 + capPct)) / 100 + 1e-6);

export const increasePct = (from: number, to: number): number => Math.round((to / from - 1) * 10_000) / 100;
