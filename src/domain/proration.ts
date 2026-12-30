import { type IsoDate, type Period, addDays, dayOf, daysInPeriod, diffDays, firstDay, lastDay, maxDate, minDate } from "./dates";

export interface Stay {
  moveIn: IsoDate;
  /** Last day in the unit; null while the tenant still lives there. */
  moveOut: IsoDate | null;
}

export interface RentTerm {
  startDate: IsoDate;
  endDate: IsoDate;
  monthlyRent: number;
}

function overlap(period: Period, from: IsoDate, to: IsoDate | null): { from: IsoDate; to: IsoDate } | null {
  const start = maxDate(from, firstDay(period));
  const end = to === null ? lastDay(period) : minDate(to, lastDay(period));
  return start <= end ? { from: start, to: end } : null;
}

/** Real days lived in during the month. Used to share fixed utility charges. */
export function occupiedDays(period: Period, stay: Stay): number {
  const range = overlap(period, stay.moveIn, stay.moveOut);
  return range ? diffDays(range.from, range.to) + 1 : 0;
}

/**
 * Rent days on the 30-day commercial month used in Colombia. Counted as the
 * difference of two running totals, so consecutive ranges of one month always
 * add up to exactly 30, whatever its length.
 */
export function rentDays(period: Period, from: IsoDate, to: IsoDate | null): number {
  const range = overlap(period, from, to);
  if (!range) return 0;
  const elapsed = (day: number) => (day >= daysInPeriod(period) ? 30 : Math.min(day, 30));
  return elapsed(dayOf(range.to)) - elapsed(dayOf(range.from) - 1);
}

export interface RentForPeriod {
  days: number;
  amount: number;
  /** One entry per rent in force that month: two when a renewal falls mid-month. */
  parts: { days: number; monthlyRent: number; amount: number }[];
}

/**
 * Rent of one month. Entry and exit months pay only the days lived in, and a
 * mid-month renewal charges each part at its own rent. A term that ran out keeps
 * its rent until the next one starts (automatic extension).
 */
export function rentForPeriod(period: Period, stay: Stay, terms: RentTerm[]): RentForPeriod {
  const ordered = [...terms].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const parts = ordered.flatMap((term, index) => {
    const next = ordered[index + 1];
    const termEnd = next ? addDays(next.startDate, -1) : null;
    const end = stay.moveOut === null ? termEnd : termEnd === null ? stay.moveOut : minDate(termEnd, stay.moveOut);
    const days = rentDays(period, maxDate(term.startDate, stay.moveIn), end);
    if (days === 0) return [];
    return [{ days, monthlyRent: term.monthlyRent, amount: Math.round((term.monthlyRent * days) / 30) }];
  });
  return {
    days: parts.reduce((sum, part) => sum + part.days, 0),
    amount: parts.reduce((sum, part) => sum + part.amount, 0),
    parts,
  };
}
