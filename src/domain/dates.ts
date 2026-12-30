/**
 * Calendar helpers on plain strings: a date is "YYYY-MM-DD" and a billing
 * period is "YYYY-MM". Both sort and compare as text and carry no time zone,
 * so a contract date never moves a day because of where the server runs.
 */
export type IsoDate = string;
export type Period = string;

const DAY_MS = 86_400_000;

const toUtc = (date: IsoDate) => Date.parse(`${date}T00:00:00Z`);
const fromUtc = (ms: number): IsoDate => new Date(ms).toISOString().slice(0, 10);

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = toUtc(value);
  return !Number.isNaN(ms) && fromUtc(ms) === value;
}

export const isPeriod = (value: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

export function todayInBogota(now: Date = new Date()): IsoDate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(now);
}

export const dayOf = (date: IsoDate): number => Number(date.slice(8, 10));
export const periodOf = (date: IsoDate): Period => date.slice(0, 7);
export const addDays = (date: IsoDate, days: number): IsoDate => fromUtc(toUtc(date) + days * DAY_MS);
export const diffDays = (from: IsoDate, to: IsoDate): number => Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
export const minDate = (a: IsoDate, b: IsoDate): IsoDate => (a < b ? a : b);
export const maxDate = (a: IsoDate, b: IsoDate): IsoDate => (a > b ? a : b);

export function daysInPeriod(period: Period): number {
  return new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0)).getUTCDate();
}

export const firstDay = (period: Period): IsoDate => `${period}-01`;
export const lastDay = (period: Period): IsoDate => `${period}-${String(daysInPeriod(period)).padStart(2, "0")}`;

export function addPeriods(period: Period, months: number): Period {
  const index = Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7)) - 1 + months;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** The given day of the month, or its last day when the month is shorter. */
export function dateIn(period: Period, day: number): IsoDate {
  return `${period}-${String(Math.min(day, daysInPeriod(period))).padStart(2, "0")}`;
}

export const addMonths = (date: IsoDate, months: number): IsoDate =>
  dateIn(addPeriods(periodOf(date), months), dayOf(date));

/** Last day of a term: 12 months from 2026-03-15 run through 2027-03-14. */
export const endOfTerm = (start: IsoDate, months: number): IsoDate => addDays(addMonths(start, months), -1);
