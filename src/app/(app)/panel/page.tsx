import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChargeBadge, ContractBadge } from "@/components/badges";
import { CollectionsChart } from "@/components/collections-chart";
import { Empty, PageHeader, Panel, TableScroll, cx, textLink } from "@/components/ui";
import { diffDays } from "@/domain/dates";
import { type TourStep, dashboard, endOf } from "@/features/dashboard";
import { chargeState } from "@/features/ledger";
import { capitalize } from "@/lib/i18n";
import { getI18n, pageTitle } from "@/lib/language";
import { requireSession } from "@/lib/session";

export const generateMetadata = pageTitle("Panel");

export default async function DashboardPage() {
  const { t, longDate, moneyShort, percent, count, shortDate, money } = await getI18n();
  const { ctx } = await requireSession();
  const data = dashboard(ctx);
  const billed = data.billed.paid + data.billed.owed;
  const collectedPct = billed > 0 ? (data.billed.paid / billed) * 100 : 0;
  const debtors = new Set(data.overdue.map((row) => row.tenantId)).size;
  return (
    <>
      <PageHeader title={t("Panel")} detail={capitalize(longDate(ctx.today))} />
      <Tour steps={data.tour} />
      <div className="mb-5 grid overflow-hidden rounded-xl border border-line bg-line gap-px sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={t("Recaudo de {month}", { month: { month: data.period } })} value={moneyShort(data.billed.paid)} detail={t("{a} de {b}", { a: percent(collectedPct), b: moneyShort(billed) })} href="/cobros" meter={collectedPct} />
        <Stat label={t("Cartera vencida")} value={moneyShort(data.overdueTotal)} detail={count(debtors, "tenant")} href="/cobros?ver=cartera" isBad={data.overdueTotal > 0} />
        <Stat label={t("Ocupación")} value={t("{a} de {b}", { a: data.units.rented, b: data.units.total })} detail={count(data.units.ready, "freeUnit")} href="/inmuebles" />
        <Stat label={t("Contratos por atender")} value={String(data.attention.length)} detail={t("Vencen, se prorrogaron o tienen preaviso")} href="/contratos?estado=atender" />
      </div>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-5">
          <Panel title={t("Facturado por mes")}>
            <CollectionsChart months={data.months} />
          </Panel>
          <Panel title={t("Por cobrar")} action={<Link href="/cobros" className={cx(textLink, "text-sm")}>{t("Ver cobros")}</Link>}>
            {data.toCollect.length === 0 ? (
              <Empty>{t("Nadie debe hoy.")}</Empty>
            ) : (
              <TableScroll>
                <table className="data-table">
                  <tbody>
                    {data.toCollect.slice(0, 8).map((row) => (
                      <tr key={row.id}>
                        <td>
                          <Link href={`/cobros/${row.id}`} className={textLink}>
                            {row.tenantName}
                          </Link>
                          <div className="text-ink-3">
                            {row.propertyName}, {row.unitCode}
                          </div>
                        </td>
                        <td>
                          <ChargeBadge state={chargeState(row, ctx.today)} />
                          <div className="mt-1 text-ink-3">{shortDate(row.dueOn)}</div>
                        </td>
                        <td className="num font-medium">{money(row.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            )}
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title={t("Facturas EPM por pagar")} action={<Link href="/servicios" className={cx(textLink, "text-sm")}>{t("Ver servicios")}</Link>}>
            {data.bills.length === 0 ? (
              <Empty>{t("Todas las facturas registradas están pagadas.")}</Empty>
            ) : (
              <TableScroll>
                <table className="data-table">
                  <tbody>
                    {data.bills.map(({ bill, property }) => (
                      <tr key={bill.id}>
                        <td>
                          <Link href={`/servicios/${bill.id}`} className={textLink}>
                            {property.name}
                          </Link>
                          <div className="text-ink-3">{t("Vence el {date}", { date: { date: bill.dueOn } })}</div>
                        </td>
                        <td className="num">{money(bill.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            )}
          </Panel>
          <Panel title={t("Contratos por atender")}>
            {data.attention.length === 0 ? (
              <Empty>{t("Ningún contrato necesita una decisión.")}</Empty>
            ) : (
              <TableScroll>
                <table className="data-table">
                  <tbody>
                    {data.attention.map((row) => {
                      const days = diffDays(ctx.today, endOf(row));
                      return (
                        <tr key={row.contract.id}>
                          <td>
                            <Link href={`/contratos/${row.contract.id}`} className={textLink}>
                              {row.tenant.fullName}
                            </Link>
                            <div className="text-ink-3">
                              {row.property.name}, {row.unit.code}
                            </div>
                          </td>
                          <td>
                            <ContractBadge status={row.status} />
                            <div className="mt-1 text-ink-3">{days < 0 ? t("Terminó hace {days}", { days: { count: -days, noun: "day" } }) : days === 0 ? t("Hoy") : t("En {days}", { days: { count: days, noun: "day" } })}</div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableScroll>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

function Stat({ label, value, detail, href, meter, isBad }: { label: string; value: ReactNode; detail: string; href: string; meter?: number; isBad?: boolean }) {
  return (
    <Link href={href} className="block bg-surface px-5 py-4 transition-colors hover:bg-mist/60 focus-visible:-outline-offset-2">
      <span className="text-sm text-ink-2">{label}</span>
      <strong className={cx("mt-1 block text-2xl font-semibold tracking-tight", isBad && "text-brick-ink")}>{value}</strong>
      <span className="mt-0.5 block text-sm text-ink-3">{detail}</span>
      {meter !== undefined && (
        <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-leaf">
          <span className="block h-full rounded-full bg-paid" style={{ width: `${Math.min(100, meter)}%` }} />
        </span>
      )}
    </Link>
  );
}

async function Tour({ steps }: { steps: TourStep[] }) {
  const { t, say } = await getI18n();
  const done = steps.filter((step) => step.done).length;
  if (done === steps.length) return null;
  const next = steps.findIndex((step) => !step.done);
  return (
    <section className="mb-5 rounded-xl bg-night p-5 text-white" aria-labelledby="tour">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="tour" className="font-semibold">
          {t("Prueba el ciclo del mes en cuatro pasos")}
        </h2>
        <p className="text-sm text-white/70 tnum">
          {t("{a} de {b}", { a: done, b: steps.length })}
        </p>
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((step, index) => (
          <li key={step.title}>
            <Link
              href={step.href}
              className={cx(
                "flex h-full items-start gap-3 rounded-lg px-3 py-3 transition-colors focus-visible:outline-bloom",
                index === next ? "bg-bloom text-ink hover:bg-[#ffd84a]" : "bg-night-2 hover:bg-[#1d4a3a]",
              )}
            >
              <span className={cx("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold", step.done ? "bg-paid text-white" : index === next ? "bg-ink text-white" : "bg-white/15")}>
                {step.done ? <Check size={13} strokeWidth={3} aria-label={t("Hecho")} /> : index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{t(step.title)}</span>
                <span className={cx("block text-sm", index === next ? "text-ink-2" : "text-white/70")}>{say(step.detail)}</span>
              </span>
              <ChevronRight size={16} className="mt-1 shrink-0 opacity-60" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
