import type { IsoDate, Period } from "@/domain/dates";
import { EN } from "./en";

export const LANGS = ["es", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const isLang = (value: unknown): value is Lang => (LANGS as readonly unknown[]).includes(value);

/** Browsers list their languages by preference. English when theirs comes first, Spanish for everyone else. */
export const preferredLang = (accepted: string | null): Lang => (/^\s*en\b/i.test(accepted ?? "") ? "en" : "es");

/** A Spanish text of the interface. One without its English twin does not compile. */
export type Text = keyof typeof EN;
export const isText = (value: string): value is Text => Object.hasOwn(EN, value);

const NOUNS = {
  charge: { es: ["cobro", "cobros"], en: ["charge", "charges"] },
  day: { es: ["día", "días"], en: ["day", "days"] },
  email: { es: ["correo nuevo", "correos nuevos"], en: ["new email", "new emails"] },
  freeUnit: { es: ["unidad disponible", "unidades disponibles"], en: ["unit available", "units available"] },
  person: { es: ["persona", "personas"], en: ["person", "people"] },
  renewal: { es: ["renovación", "renovaciones"], en: ["renewal", "renewals"] },
  tenant: { es: ["inquilino", "inquilinos"], en: ["tenant", "tenants"] },
} as const;
export type Noun = keyof typeof NOUNS;

/** A value inside a text. Amounts and dates travel raw and are written in the reader's language. */
export type Param =
  | string
  | number
  | { money: number }
  | { percent: number }
  | { quantity: number }
  | { month: Period }
  | { date: IsoDate }
  | { count: number; noun: Noun }
  | { lower: Text };
export type Params = Record<string, Param>;

/** What happened, kept as data so it can be read later in either language. */
export interface Message {
  text: Text;
  params?: Params;
}

const MONTHS = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
} as const;

export interface I18n {
  lang: Lang;
  t: (text: Text, params?: Params) => string;
  say: (message: Message) => string;
  count: (value: number, noun: Noun) => string;
  /** Whole pesos: $1.450.000 or $1,450,000. */
  money: (value: number) => string;
  /** Short form for chart axes and tiles: $12,4 M or $12.4M. */
  moneyShort: (value: number) => string;
  rate: (value: number) => string;
  quantity: (value: number) => string;
  percent: (value: number) => string;
  monthShort: (period: Period) => string;
  monthYear: (period: Period) => string;
  /** 15 mar 2026 or Mar 15, 2026 */
  shortDate: (date: IsoDate) => string;
  /** 15 de marzo de 2026 or March 15, 2026 */
  longDate: (date: IsoDate) => string;
}

function create(lang: Lang): I18n {
  const locale = { es: "es-CO", en: "en-US" }[lang];
  const integer = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const twoDecimals = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const isSpanish = lang === "es";
  const gap = isSpanish ? " " : "";
  const monthName = (period: Period) => MONTHS[lang][Number(period.slice(5, 7)) - 1]!;
  const day = (date: IsoDate) => Number(date.slice(8, 10));
  const year = (date: IsoDate) => date.slice(0, 4);

  const i18n: I18n = {
    lang,
    t: (text, params = {}) =>
      (isSpanish ? text : EN[text]).replace(/\{(\w+)\}/g, (slot, name: string) => (Object.hasOwn(params, name) ? show(params[name]!) : slot)),
    say: ({ text, params }) => i18n.t(text, params),
    count: (value, noun) => `${integer.format(value)} ${NOUNS[noun][lang][value === 1 ? 0 : 1]}`,
    money: (value) => `${value < 0 ? "-" : ""}$${integer.format(Math.abs(Math.round(value)))}`,
    moneyShort: (value) => (Math.abs(value) >= 1_000_000 ? `$${decimal.format(value / 1_000_000)}${gap}M` : i18n.money(value)),
    rate: (value) => `$${twoDecimals.format(value)}`,
    quantity: (value) => decimal.format(value),
    percent: (value) => `${decimal.format(value)}${gap}%`,
    monthShort: (period) => monthName(period).slice(0, 3),
    monthYear: (period) => `${monthName(period)} ${year(period)}`,
    shortDate: (date) => (isSpanish ? `${day(date)} ${i18n.monthShort(date)} ${year(date)}` : `${i18n.monthShort(date)} ${day(date)}, ${year(date)}`),
    longDate: (date) => (isSpanish ? `${day(date)} de ${monthName(date)} de ${year(date)}` : `${monthName(date)} ${day(date)}, ${year(date)}`),
  };

  function show(value: Param): string {
    if (typeof value !== "object") return String(value);
    if ("money" in value) return i18n.money(value.money);
    if ("percent" in value) return i18n.percent(value.percent);
    if ("quantity" in value) return i18n.quantity(value.quantity);
    if ("month" in value) return i18n.monthYear(value.month);
    if ("date" in value) return i18n.shortDate(value.date);
    if ("lower" in value) return i18n.t(value.lower).toLowerCase();
    return i18n.count(value.count, value.noun);
  }
  return i18n;
}

const READY = { es: create("es"), en: create("en") };
export const i18n = (lang: Lang): I18n => READY[lang];

export const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** An error meant for the person using the app. Its `message`, for logs and tests, is the Spanish one. */
export class SpokenError extends Error {
  readonly said: Message;
  constructor(text: Text, params?: Params) {
    super(READY.es.t(text, params));
    this.said = { text, params };
  }
}
