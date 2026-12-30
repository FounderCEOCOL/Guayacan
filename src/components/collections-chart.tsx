"use client";

import { useState } from "react";
import type { Period } from "@/domain/dates";
import { capitalize } from "@/lib/i18n";
import { useI18n } from "./language";

export interface MonthTotals {
  period: Period;
  paid: number;
  owed: number;
}

const HEIGHT = 200;
const BAR = 24;

function axisMax(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, value)));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((step) => step * magnitude).find((top) => top >= value)!;
}

/** Collected and still owed, by month of the charge. */
export function CollectionsChart({ months }: { months: MonthTotals[] }) {
  const { t, monthYear, money, moneyShort, monthShort } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const top = axisMax(Math.max(...months.map((m) => m.paid + m.owed)));
  const ticks = [0, top / 2, top];
  const shown = active === null ? null : months[active]!;

  return (
    <div className="px-5 pb-5">
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-ink-2">
        <span className="flex items-center gap-2">
          <i className="size-2.5 rounded-[3px] bg-paid" /> {t("Recaudado")}
        </span>
        <span className="flex items-center gap-2">
          <i className="size-2.5 rounded-[3px] bg-owed" /> {t("Por cobrar")}
        </span>
        <button type="button" onClick={() => setAsTable(!asTable)} className="ml-auto font-medium text-brand hover:underline">
          {asTable ? t("Ver gráfico") : t("Ver tabla")}
        </button>
      </div>
      {asTable ? (
        <div className="max-h-[14.5rem] overflow-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("Mes")}</th>
                <th className="num">{t("Recaudado")}</th>
                <th className="num">{t("Por cobrar")}</th>
              </tr>
            </thead>
            <tbody>
              {months.toReversed().map((month) => (
                <tr key={month.period}>
                  <td>{capitalize(monthYear(month.period))}</td>
                  <td className="num">{money(month.paid)}</td>
                  <td className="num">{money(month.owed)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative flex gap-3" onPointerLeave={() => setActive(null)}>
          <div className="relative w-12 shrink-0 text-right text-xs text-ink-3 tnum" style={{ height: HEIGHT }} aria-hidden>
            {ticks.map((tick) => (
              <span key={tick} className="absolute right-0 translate-y-1/2" style={{ bottom: (tick / top) * HEIGHT }}>
                {tick === 0 ? "0" : moneyShort(tick)}
              </span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1">
            <div className="absolute inset-x-0 top-0" style={{ height: HEIGHT }} aria-hidden>
              {ticks.map((tick) => (
                <div key={tick} className="absolute inset-x-0 h-px bg-line" style={{ bottom: (tick / top) * HEIGHT }} />
              ))}
            </div>
            <div className="relative flex">
              {months.map((month, index) => {
                const paid = (month.paid / top) * HEIGHT;
                const owed = (month.owed / top) * HEIGHT;
                return (
                  <button
                    key={month.period}
                    type="button"
                    aria-label={t("{month}: recaudado {paid}, por cobrar {owed}", { month: { month: month.period }, paid: { money: month.paid }, owed: { money: month.owed } })}
                    onPointerEnter={() => setActive(index)}
                    onFocus={() => setActive(index)}
                    onBlur={() => setActive(null)}
                    className="group flex min-w-0 flex-1 flex-col items-center"
                  >
                    <span className="flex w-full flex-col items-center justify-end" style={{ height: HEIGHT }}>
                      {owed > 0 && <span className="w-[62%] rounded-t bg-owed group-hover:brightness-110" style={{ height: Math.max(3, owed), maxWidth: BAR, marginBottom: paid > 0 ? 2 : 0 }} />}
                      {paid > 0 && <span className={`w-[62%] bg-paid group-hover:brightness-110 ${owed > 0 ? "" : "rounded-t"}`} style={{ height: paid, maxWidth: BAR }} />}
                    </span>
                    <span className={`mt-2 text-xs ${active === index ? "font-semibold text-ink" : "text-ink-3"} ${index % 2 ? "max-sm:invisible" : ""}`}>{monthShort(month.period)}</span>
                  </button>
                );
              })}
            </div>
            {shown && (
              <div
                className="pointer-events-none absolute top-0 z-10 w-48 rounded-lg border border-line bg-surface p-3 text-sm shadow-lg"
                style={active! < months.length / 2 ? { left: `${((active! + 1) / months.length) * 100}%` } : { right: `${((months.length - active!) / months.length) * 100}%` }}
              >
                <p className="mb-1.5 text-ink-3">{capitalize(monthYear(shown.period))}</p>
                <p className="flex items-center gap-2">
                  <i className="h-0.5 w-3 bg-paid" />
                  <strong className="tnum">{money(shown.paid)}</strong>
                  <span className="text-ink-3">{t("recaudado")}</span>
                </p>
                <p className="mt-1 flex items-center gap-2">
                  <i className="h-0.5 w-3 bg-owed" />
                  <strong className="tnum">{money(shown.owed)}</strong>
                  <span className="text-ink-3">{t("por cobrar")}</span>
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
