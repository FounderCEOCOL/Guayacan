import { SpokenError } from "@/lib/i18n";
import { type IsoDate, type Period, isIsoDate, periodOf } from "./dates";
import type { BillCosts } from "./allocation";

/**
 * Reads the text of an EPM bill: one utility account for a whole property.
 *
 * The layout is this demo's own (no real bill is reproduced), but the job is
 * the real one: Spanish number formats, a consumption, a rate, a fixed charge
 * and a subsidy or contribution per service, and a printed total that has to
 * match the lines. A bill that does not add up is rejected, never "fixed".
 */
export interface ServiceLine {
  consumption: number;
  unitRate: number;
  variable: number;
  /** Negative for a subsidy (strata 1 to 3), positive for a contribution (5, 6 and commercial). */
  adjustment: number;
  fixed: number;
}

export interface EpmBill {
  documentNumber: string;
  epmContract: string;
  address: string;
  stratum: number;
  period: Period;
  periodStart: IsoDate;
  periodEnd: IsoDate;
  issuedOn: IsoDate;
  dueOn: IsoDate;
  energy: ServiceLine;
  water: ServiceLine;
  sewer: ServiceLine;
  gas: ServiceLine;
  cleaning: number;
  lighting: number;
  total: number;
}

export class EpmBillError extends SpokenError {}

const SECTIONS = [
  { key: "energy", title: "ENERGIA", unit: "kWh" },
  { key: "water", title: "ACUEDUCTO", unit: "m3" },
  { key: "sewer", title: "ALCANTARILLADO", unit: "m3" },
  { key: "gas", title: "GAS NATURAL", unit: "m3" },
] as const;

export type ServiceKey = (typeof SECTIONS)[number]["key"];

export const lineTotal = (line: ServiceLine): number => line.variable + line.adjustment + line.fixed;

const billLinesTotal = (bill: Omit<EpmBill, "total">): number =>
  SECTIONS.reduce((sum, { key }) => sum + lineTotal(bill[key]), 0) + bill.cleaning + bill.lighting;

export const withTotal = (bill: Omit<EpmBill, "total">): EpmBill => ({ ...bill, total: billLinesTotal(bill) });

// ── Text ⇄ numbers ───────────────────────────────────────────────────────────

const int = (value: number) => Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const pesos = (value: number) => `${value < 0 ? "-" : ""}$ ${int(Math.abs(value))}`;
const rate = (value: number) => {
  const [whole, decimals] = value.toFixed(2).split(".");
  return `${int(Number(whole))},${decimals}`;
};
const slashDate = (date: IsoDate) => date.split("-").reverse().join("/");

/** "1.234.567,89" → 1234567.89, "-$ 12.300" → -12300. */
export function parseColombianNumber(text: string): number {
  const clean = text.replace(/[$\s]/g, "").replace(/\./g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(clean)) throw new EpmBillError("Valor ilegible en la factura: «{text}»", { text: text.trim() });
  return Number(clean);
}

const MONTHS = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];

export function renderEpmBill(bill: EpmBill): string {
  const row = (label: string, value: string) => `  ${label.padEnd(34, ".")} ${value.padStart(14)}`;
  const [year, month] = bill.period.split("-");
  return [
    "SERVICIOS PUBLICOS EPM",
    "DOCUMENTO DE DEMOSTRACION, SIN VALOR DE COBRO",
    "",
    `Documento equivalente: ${bill.documentNumber}`,
    `Contrato: ${bill.epmContract}`,
    `Direccion: ${bill.address}`,
    `Estrato: ${bill.stratum}`,
    `Mes facturado: ${MONTHS[Number(month) - 1]} ${year}`,
    `Periodo de consumo: ${slashDate(bill.periodStart)} a ${slashDate(bill.periodEnd)}`,
    `Fecha de emision: ${slashDate(bill.issuedOn)}`,
    `Pago oportuno hasta: ${slashDate(bill.dueOn)}`,
    ...SECTIONS.flatMap(({ key, title, unit }) => {
      const line = bill[key];
      return [
        "",
        title,
        row("Consumo", `${int(line.consumption)} ${unit}`),
        row("Tarifa", `$ ${rate(line.unitRate)}`),
        row("Valor consumo", pesos(line.variable)),
        ...(line.adjustment === 0 ? [] : [row(line.adjustment < 0 ? "Subsidio" : "Contribucion", pesos(line.adjustment))]),
        ...(line.fixed === 0 ? [] : [row("Cargo fijo", pesos(line.fixed))]),
      ];
    }),
    "",
    "OTRAS ENTIDADES",
    row("Aseo", pesos(bill.cleaning)),
    row("Alumbrado publico", pesos(bill.lighting)),
    "",
    row("TOTAL A PAGAR", pesos(bill.total)),
  ].join("\n");
}

// ── Parser ───────────────────────────────────────────────────────────────────

function header(text: string, label: string): string {
  const match = text.match(new RegExp(`^${label}:[ \\t]*(.+)$`, "mi"));
  if (!match) throw new EpmBillError("La factura no trae el dato «{label}»", { label });
  return match[1]!.trim();
}

function parseDate(text: string): IsoDate {
  const iso = text.trim().split("/").reverse().join("-");
  if (!isIsoDate(iso)) throw new EpmBillError("Fecha ilegible en la factura: «{text}»", { text: text.trim() });
  return iso;
}

function section(text: string, title: string): string {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.trim() === title);
  if (start === -1) throw new EpmBillError("La factura no trae la sección «{title}»", { title });
  const end = lines.findIndex((line, index) => index > start && line.trim() === "");
  return lines.slice(start + 1, end === -1 ? undefined : end).join("\n");
}

function amount(block: string, label: string, fallback?: number): number {
  const match = block.match(new RegExp(`^[ \\t]*${label}\\.+[ \\t]*(.+)$`, "mi"));
  if (!match) {
    if (fallback !== undefined) return fallback;
    throw new EpmBillError("La factura no trae el valor «{label}»", { label });
  }
  return parseColombianNumber(match[1]!.replace(/(kWh|m3)\s*$/i, ""));
}

export function parseEpmBill(raw: string): EpmBill {
  // The labels are matched without accents, however the email writes them.
  const text = raw.replace(/\r\n/g, "\n").normalize("NFD").replace(/\u0301/g, "").normalize("NFC");
  const range = header(text, "Periodo de consumo").split(" a ");
  const periodStart = parseDate(range[0] ?? "");
  const periodEnd = parseDate(range[1] ?? "");

  const service = (title: string): ServiceLine => {
    const block = section(text, title);
    return {
      consumption: amount(block, "Consumo"),
      unitRate: amount(block, "Tarifa"),
      variable: amount(block, "Valor consumo"),
      adjustment: amount(block, "Subsidio", 0) + amount(block, "Contribucion", 0),
      fixed: amount(block, "Cargo fijo", 0),
    };
  };
  const others = section(text, "OTRAS ENTIDADES");

  const bill: EpmBill = {
    documentNumber: header(text, "Documento equivalente"),
    epmContract: header(text, "Contrato"),
    address: header(text, "Direccion"),
    stratum: Number(header(text, "Estrato")),
    period: periodOf(periodEnd),
    periodStart,
    periodEnd,
    issuedOn: parseDate(header(text, "Fecha de emision")),
    dueOn: parseDate(header(text, "Pago oportuno hasta")),
    energy: service("ENERGIA"),
    water: service("ACUEDUCTO"),
    sewer: service("ALCANTARILLADO"),
    gas: service("GAS NATURAL"),
    cleaning: amount(others, "Aseo"),
    lighting: amount(others, "Alumbrado publico"),
    total: amount(text, "TOTAL A PAGAR"),
  };

  const expected = billLinesTotal(bill);
  if (expected !== bill.total) {
    throw new EpmBillError("El total impreso ({total}) no coincide con la suma de los conceptos ({expected})", { total: { money: bill.total }, expected: { money: expected } });
  }
  return bill;
}

/** What the split needs: each service's net cost, with all fixed charges together. */
export function billCosts(bill: EpmBill): BillCosts {
  const net = (line: ServiceLine) => line.variable + line.adjustment;
  return {
    energyKwh: bill.energy.consumption,
    energyCost: net(bill.energy),
    waterM3: bill.water.consumption,
    waterCost: net(bill.water),
    sewerCost: net(bill.sewer),
    gasM3: bill.gas.consumption,
    gasCost: net(bill.gas),
    fixedCharges: SECTIONS.reduce((sum, { key }) => sum + bill[key].fixed, 0),
    cleaningCost: bill.cleaning,
    lightingCost: bill.lighting,
  };
}
