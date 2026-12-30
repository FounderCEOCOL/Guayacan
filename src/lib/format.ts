import type { Concept, PaymentMethod } from "@/db/schema";
import type { IsoDate, Period } from "@/domain/dates";
import type { ServiceKey } from "@/domain/epm-bill";
import type { Service } from "@/domain/allocation";

const integer = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
const twoDecimals = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const money = (value: number): string => `${value < 0 ? "-" : ""}$${integer.format(Math.abs(Math.round(value)))}`;
/** Short form for chart axes and tiles: $12,4 M. */
export const moneyShort = (value: number): string =>
  Math.abs(value) >= 1_000_000 ? `$${decimal.format(value / 1_000_000)} M` : money(value);
export const rate = (value: number): string => `$${twoDecimals.format(value)}`;
export const quantity = (value: number): string => decimal.format(value);
export const percent = (value: number): string => `${decimal.format(value)} %`;

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export const monthName = (period: Period): string => MONTHS[Number(period.slice(5, 7)) - 1]!;
export const monthShort = (period: Period): string => monthName(period).slice(0, 3);
export const monthYear = (period: Period): string => `${monthName(period)} ${period.slice(0, 4)}`;
export const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
/** 15 mar 2026 */
export const shortDate = (date: IsoDate): string =>
  `${Number(date.slice(8, 10))} ${monthName(date).slice(0, 3)} ${date.slice(0, 4)}`;
/** 15 de marzo de 2026 */
export const longDate = (date: IsoDate): string =>
  `${Number(date.slice(8, 10))} de ${monthName(date)} de ${date.slice(0, 4)}`;

export const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

/** Identity numbers are shown by their last four digits everywhere but the contract itself. */
export const maskDocument = (document: string): string => `CC ···${document.replace(/\D/g, "").slice(-4)}`;

export const UNIT_KIND = { apartment: "Apartamento", studio: "Apartaestudio", commercial: "Local comercial" } as const;
export const LEASE_KIND = { housing: "Vivienda", commercial: "Comercial" } as const;
export const GUARANTEE = { cosigner: "Codeudor", insurance: "Póliza de arrendamiento", deposit: "Depósito" } as const;
export const SERVICE: Record<Service, string> = { energy: "Energía", water: "Agua", gas: "Gas" };
export const SERVICE_UNIT: Record<Service, string> = { energy: "kWh", water: "m³", gas: "m³" };
export const BILL_SECTION: Record<ServiceKey, string> = {
  energy: "Energía",
  water: "Acueducto",
  sewer: "Alcantarillado",
  gas: "Gas natural",
};
export const CONCEPT: Record<Concept, string> = {
  rent: "Arriendo",
  energy: "Energía",
  water: "Acueducto",
  sewer: "Alcantarillado",
  gas: "Gas natural",
  fixed: "Cargos fijos",
  cleaning: "Aseo",
  lighting: "Alumbrado público",
  deposit: "Devolución del depósito",
};
export const PAYMENT_METHOD: Record<PaymentMethod, string> = {
  transfer: "Transferencia",
  nequi: "Nequi",
  pse: "PSE",
  cash: "Efectivo",
};
