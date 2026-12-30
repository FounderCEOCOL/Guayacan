import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { type Period, addPeriods } from "@/domain/dates";
import { capitalize } from "@/lib/i18n";
import { getI18n } from "@/lib/language";

export async function MonthNav({ period, min, max, href }: { period: Period; min: Period; max: Period; href: (period: Period) => string }) {
  const { monthYear, t } = await getI18n();
  const step = (target: Period, label: string, Icon: typeof ChevronLeft) => {
    const style = "flex size-9 items-center justify-center rounded-lg";
    return target < min || target > max ? (
      <span className={`${style} text-ink-3/40`} aria-hidden>
        <Icon size={18} />
      </span>
    ) : (
      <Link href={href(target)} scroll={false} className={`${style} hover:bg-mist`} aria-label={`${label}, ${monthYear(target)}`}>
        <Icon size={18} />
      </Link>
    );
  };
  return (
    <div className="flex items-center rounded-lg border border-line bg-surface">
      {step(addPeriods(period, -1), t("Mes anterior"), ChevronLeft)}
      <span className="min-w-36 text-center text-[0.9375rem] font-medium">{capitalize(monthYear(period))}</span>
      {step(addPeriods(period, 1), t("Mes siguiente"), ChevronRight)}
    </div>
  );
}
