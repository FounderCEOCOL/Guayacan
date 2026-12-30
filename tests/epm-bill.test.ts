import { describe, expect, it } from "vitest";
import { type EpmBill, EpmBillError, billCosts, parseColombianNumber, parseEpmBill, renderEpmBill, withTotal } from "@/domain/epm-bill";

const line = (consumption: number, unitRate: number, adjustment: number, fixed: number) => ({ consumption, unitRate, variable: Math.round(consumption * unitRate), adjustment, fixed });
const bill: EpmBill = withTotal({
  documentNumber: "DEMO-9900512-202611", epmContract: "9900512", address: "Carrera 78 # 29-00", stratum: 3, period: "2026-11",
  periodStart: "2026-11-01", periodEnd: "2026-11-30", issuedOn: "2026-12-03", dueOn: "2027-01-04",
  energy: line(598, 917.17, -61_200, 0), water: line(48, 3_698.37, -12_000, 39_400), sewer: line(48, 3_236.29, 0, 20_840), gas: line(48, 3_115.14, 0, 18_520),
  cleaning: 115_600, lighting: 59_200,
});

describe("EPM bill reader", () => {
  it("reads back exactly what the bill says", () => {
    expect(parseEpmBill(renderEpmBill(bill))).toEqual(bill);
  });
  it("tolerates accents, extra spaces and Windows line ends", () => {
    const messy = renderEpmBill(bill).replace("ENERGIA", "ENERGÍA").replace("Direccion", "Dirección").replaceAll("\n", "  \r\n");
    expect(parseEpmBill(messy).total).toBe(bill.total);
  });
  it("refuses a bill whose lines do not add up to the printed total", () => {
    const text = renderEpmBill({ ...bill, total: bill.total + 1_000 });
    expect(() => parseEpmBill(text)).toThrow(EpmBillError);
  });
  it.each(["", "Hola, esto no es una factura", renderEpmBill(bill).slice(0, 400)])("refuses text that is not a whole bill", (text) => {
    expect(() => parseEpmBill(text)).toThrow(EpmBillError);
  });
  it("reads Colombian numbers and nothing else", () => {
    expect(parseColombianNumber("1.284.419")).toBe(1_284_419);
    expect(parseColombianNumber("$ 3.698,37")).toBe(3_698.37);
    expect(() => parseColombianNumber("abc")).toThrow(EpmBillError);
  });
  it("keeps the total when it groups the costs to split", () => {
    const costs = billCosts(bill);
    expect(costs.energyCost + costs.waterCost + costs.sewerCost + costs.gasCost + costs.fixedCharges + costs.cleaningCost + costs.lightingCost).toBe(bill.total);
  });
});
