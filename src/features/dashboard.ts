import { asc, eq, isNull } from "drizzle-orm";
import { epmBills, properties } from "@/db/schema";
import { addPeriods, diffDays, periodOf } from "@/domain/dates";
import type { Message, Text } from "@/lib/i18n";
import type { Ctx } from "./context";
import { type ContractRow, listContracts } from "./contracts";
import { chargeState, listCharges } from "./ledger";
import { listUnits } from "./properties";
import { pendingMail, utilitiesOverview } from "./utilities";

export interface TourStep {
  done: boolean;
  title: Text;
  detail: Message;
  href: string;
}

export function dashboard(ctx: Ctx) {
  const period = periodOf(ctx.today);
  const closed = addPeriods(period, -1);
  const year = listCharges(ctx.db, { from: addPeriods(period, -11), to: period });
  const months = Array.from({ length: 12 }, (_, i) => addPeriods(period, i - 11)).map((month) => {
    const rows = year.filter((row) => row.period === month);
    return {
      period: month,
      paid: rows.reduce((sum, row) => sum + row.paid, 0),
      owed: rows.reduce((sum, row) => sum + Math.max(0, row.balance), 0),
    };
  });
  const overdue = listCharges(ctx.db, { overdueOn: ctx.today });
  const upcoming = year.filter((row) => row.period === period && row.balance > 0 && row.dueOn >= ctx.today);
  const units = listUnits(ctx);
  const contracts = listContracts(ctx.db, ctx.today).filter((row) => !row.contract.moveOut);
  const utilities = utilitiesOverview(ctx, closed);
  const bills = ctx.db
    .select({ bill: epmBills, property: properties })
    .from(epmBills)
    .innerJoin(properties, eq(properties.id, epmBills.propertyId))
    .where(isNull(epmBills.paidOn))
    .orderBy(asc(epmBills.dueOn))
    .all();

  return {
    period,
    closed,
    months,
    billed: months.at(-1)!,
    overdue,
    overdueTotal: overdue.reduce((sum, row) => sum + row.balance, 0),
    toCollect: [...overdue, ...upcoming].sort((a, b) => a.dueOn.localeCompare(b.dueOn)),
    units: { total: units.length, rented: units.filter((unit) => unit.contract).length, ready: units.filter((unit) => unit.status === "ready").length },
    attention: contracts
      .filter((row) => row.status !== "active" && row.status !== "scheduled")
      .sort((a, b) => endOf(a).localeCompare(endOf(b))),
    bills,
    tour: tourSteps(ctx, contracts, utilities),
  };
}

/** The date that matters for a contract that needs a decision. */
export const endOf = (row: ContractRow): string => row.contract.plannedMoveOut ?? row.terms.at(-1)!.endDate;

/** Four short tasks that show the month's cycle. Each one ticks itself off from the data. */
function tourSteps(ctx: Ctx, contracts: ContractRow[], utilities: ReturnType<typeof utilitiesOverview>): TourStep[] {
  const period = periodOf(ctx.today);
  const closed = addPeriods(period, -1);
  const open = utilities.find((row) => row.missing > 0);
  const focus = open ?? utilities.find((row) => row.property.name === "Balcones de Belén") ?? utilities[0]!;
  const charge = listCharges(ctx.db, { propertyId: focus.property.id, period }).find((row) => chargeState(row, ctx.today) !== "paid" && row.balance > 0);
  const toRenew = contracts.find((row) => row.status === "expiring" && diffDays(ctx.today, endOf(row)) <= 30);
  return [
    { done: pendingMail(ctx) === 0, title: "Importa la factura EPM", detail: { text: "Llegó al correo, falta leerla" }, href: "/servicios" },
    { done: !open, title: "Anota las lecturas", detail: { text: "Contadores de {name}", params: { name: focus.property.name } }, href: `/servicios/lecturas?inmueble=${focus.property.id}&mes=${closed}` },
    { done: !open && !charge, title: "Registra los pagos", detail: { text: "Arriendo más servicios repartidos" }, href: charge ? `/cobros/${charge.id}` : "/cobros" },
    { done: !toRenew, title: "Renueva un contrato", detail: { text: "Con el tope del IPC" }, href: toRenew ? `/contratos/${toRenew.contract.id}` : "/contratos" },
  ];
}
