import type { Metadata } from "next";
import Link from "next/link";
import { MonthNav } from "@/components/month-nav";
import { Badge, ChargeBadge, Empty, PageHeader, Panel, TableScroll, Tabs, textLink } from "@/components/ui";
import { addPeriods, periodOf } from "@/domain/dates";
import { type ChargeRow, chargeState, daysLate, listCharges } from "@/features/ledger";
import { capitalize, money, monthYear, plural, shortDate } from "@/lib/format";
import { one, periodParam } from "@/lib/params";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Cobros" };

const VIEWS = { todos: "Todos", debe: "Con saldo", pagados: "Pagados" } as const;
const AGES: [label: string, from: number, to: number][] = [
  ["1 a 30 días", 1, 30],
  ["31 a 60 días", 31, 60],
  ["Más de 60 días", 61, Infinity],
];

export default async function ChargesPage({ searchParams }: PageProps<"/cobros">) {
  const { ctx } = await requireSession();
  const query = await searchParams;
  const current = periodOf(ctx.today);
  const min = addPeriods(current, -24);
  const isPortfolio = one(query.ver) === "cartera";
  const period = periodParam(query.mes, current, min, current);
  const view = one(query.ver) in VIEWS ? (one(query.ver) as keyof typeof VIEWS) : "todos";
  const link = (params: Record<string, string>) => `/cobros?${new URLSearchParams(params)}`;

  const month = listCharges(ctx.db, { period });
  const overdue = listCharges(ctx.db, { overdueOn: ctx.today }).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const open = month.filter((row) => row.balance > 0 || row.services === "pending");
  const rows = isPortfolio ? overdue : view === "debe" ? open : view === "pagados" ? month.filter((row) => !open.includes(row)) : month;
  const sum = (key: "rent" | "utilities" | "total" | "paid" | "balance") => rows.reduce((total, row) => total + row[key], 0);

  return (
    <>
      <PageHeader
        title="Cobros"
        detail="Cada cobro suma el arriendo del mes y los servicios consumidos el mes anterior."
        actions={!isPortfolio && <MonthNav period={period} min={min} max={current} href={(mes) => link({ mes, ver: view })} />}
      />
      <div className="mb-4">
        <Tabs
          items={[
            ...Object.entries(VIEWS).map(([key, label]) => ({
              href: link({ mes: period, ver: key }),
              label,
              active: !isPortfolio && view === key,
              count: key === "todos" ? month.length : key === "debe" ? open.length : month.length - open.length,
            })),
            { href: link({ ver: "cartera" }), label: "Cartera vencida", active: isPortfolio, count: overdue.length },
          ]}
        />
      </div>
      {isPortfolio && overdue.length > 0 && (
        <dl className="mb-4 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
          {AGES.map(([label, from, to]) => {
            const group = overdue.filter((row) => daysLate(row.dueOn, ctx.today) >= from && daysLate(row.dueOn, ctx.today) <= to);
            return (
              <div key={label} className="bg-surface px-5 py-4">
                <dt className="text-sm text-ink-2">{label}</dt>
                <dd className="mt-1 text-xl font-semibold tracking-tight">{money(group.reduce((total, row) => total + row.balance, 0))}</dd>
                <dd className="text-sm text-ink-3">{plural(group.length, "cobro", "cobros")}</dd>
              </div>
            );
          })}
        </dl>
      )}
      <Panel>
        {rows.length === 0 ? (
          <div className="pt-5">
            <Empty>{isPortfolio ? "No hay cobros vencidos." : "No hay cobros con ese filtro en este mes."}</Empty>
          </div>
        ) : (
          <TableScroll>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Inquilino</th>
                  {isPortfolio && <th>Mes</th>}
                  <th>Vence</th>
                  <th className="num">Arriendo</th>
                  <th className="num">Servicios</th>
                  <th className="num">Pagado</th>
                  <th className="num">Saldo</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <Row key={row.id} row={row} today={ctx.today} withMonth={isPortfolio} />
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={isPortfolio ? 3 : 2}>Total</td>
                  <td className="num">{money(sum("rent"))}</td>
                  <td className="num">{money(sum("utilities"))}</td>
                  <td className="num">{money(sum("paid"))}</td>
                  <td className="num">{money(sum("balance"))}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </TableScroll>
        )}
      </Panel>
    </>
  );
}

function Row({ row, today, withMonth }: { row: ChargeRow; today: string; withMonth: boolean }) {
  const state = chargeState(row, today);
  return (
    <tr>
      <td>
        <Link href={`/cobros/${row.id}`} className={textLink}>
          {row.tenantName}
        </Link>
        <div className="text-ink-3">
          {row.propertyName}, {row.unitCode}
        </div>
      </td>
      {withMonth && <td className="whitespace-nowrap">{capitalize(monthYear(row.period))}</td>}
      <td className="whitespace-nowrap">
        {shortDate(row.dueOn)}
        {state === "overdue" && <div className="text-brick-ink">Hace {plural(daysLate(row.dueOn, today), "día", "días")}</div>}
      </td>
      <td className="num">{money(row.rent)}</td>
      <td className="num">{row.services === "pending" ? <span className="text-ink-3">Por calcular</span> : row.services === "none" ? <span className="text-ink-3">No aplica</span> : money(row.utilities)}</td>
      <td className="num">{money(row.paid)}</td>
      <td className="num font-medium">{money(row.balance)}</td>
      <td>
        <div className="flex flex-wrap gap-1">
          <ChargeBadge state={state} />
          {row.isFinal && <Badge tone="calm">Liquidación</Badge>}
        </div>
      </td>
    </tr>
  );
}
