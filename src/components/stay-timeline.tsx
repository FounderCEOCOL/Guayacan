import { type IsoDate, addDays, diffDays, maxDate } from "@/domain/dates";
import { cx } from "./ui";
import { getI18n } from "@/lib/language";

interface Props {
  moveIn: IsoDate;
  moveOut: IsoDate | null;
  plannedMoveOut: IsoDate | null;
  terms: { startDate: IsoDate; endDate: IsoDate; monthlyRent: number }[];
  today: IsoDate;
}

/** The whole stay on one line: entry, each agreed year with its rent, today and the exit. */
export async function StayTimeline({ moveIn, moveOut, plannedMoveOut, terms, today }: Props) {
  const { money, t, shortDate } = await getI18n();
  const lastEnd = terms.at(-1)!.endDate;
  const end = moveOut ?? maxDate(lastEnd, maxDate(today, plannedMoveOut ?? today));
  const total = Math.max(1, diffDays(moveIn, end));
  const at = (date: IsoDate) => Math.min(100, Math.max(0, (diffDays(moveIn, date) / total) * 100));
  const isExtended = !moveOut && lastEnd < today;
  const segments = [
    ...terms
      .filter((term) => term.startDate <= end)
      .map((term, index) => ({
        from: term.startDate,
        to: terms[index + 1] ? addDays(terms[index + 1]!.startDate, -1) : term.endDate < end ? term.endDate : end,
        label: money(term.monthlyRent),
        style: term.startDate > today ? "bg-leaf text-leaf-ink" : "bg-brand text-white",
      })),
    ...(isExtended ? [{ from: addDays(lastEnd, 1), to: end, label: t("Prórroga"), style: "bg-bloom text-ink" }] : []),
  ];
  const showToday = !moveOut && today >= moveIn;
  return (
    <div className="px-5 pt-3 pb-5">
      <div className={cx("relative", showToday && "pt-7")}>
        {showToday && (
          <div className="absolute inset-y-0 z-10 w-0.5 bg-ink" style={{ left: `calc(${at(today)}% - 1px)` }}>
            <span className={cx("absolute top-0 text-sm font-semibold", at(today) > 85 ? "right-2" : "left-2")}>{t("Hoy")}</span>
          </div>
        )}
        <div className="relative h-9">
          {segments.map((segment) => (
            <div
              key={segment.from}
              title={`${t("{from} a {to}", { from: { date: segment.from }, to: { date: segment.to } })}: ${segment.label}`}
              className={cx("absolute inset-y-0 flex items-center overflow-hidden rounded-md px-2.5 text-sm font-medium whitespace-nowrap tnum", segment.style)}
              style={{ left: `${at(segment.from)}%`, width: `calc(${at(segment.to) - at(segment.from)}% - 2px)` }}
            >
              {at(segment.to) - at(segment.from) > 14 && segment.label}
            </div>
          ))}
          {plannedMoveOut && !moveOut && (
            <div className="absolute -inset-y-1 w-0.5 bg-brick" style={{ left: `calc(${at(plannedMoveOut)}% - 1px)` }} title={`${t("Salida anunciada")}: ${shortDate(plannedMoveOut)}`} />
          )}
        </div>
      </div>
      <div className="mt-2 flex justify-between gap-4 text-sm">
        <span>
          <span className="block text-ink-3">{t("Entrada")}</span>
          <strong className="font-medium">{shortDate(moveIn)}</strong>
        </span>
        <span className="text-right">
          <span className="block text-ink-3">{moveOut ? t("Salida") : plannedMoveOut ? t("Salida anunciada") : isExtended ? t("Terminaba") : t("Termina")}</span>
          <strong className={cx("font-medium", plannedMoveOut && !moveOut && "text-brick-ink")}>{shortDate(moveOut ?? plannedMoveOut ?? lastEnd)}</strong>
        </span>
      </div>
    </div>
  );
}
