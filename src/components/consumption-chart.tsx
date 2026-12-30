"use client";

import { useState } from "react";
import type { Service } from "@/domain/allocation";
import type { Period } from "@/domain/dates";
import { SERVICE, SERVICE_UNIT } from "@/lib/format";
import { useI18n } from "./language";

type Month = { period: Period } & Record<Service, number>;
const COLOR: Record<Service, string> = { energy: "bg-energy", water: "bg-water", gas: "bg-gas" };
const HEIGHT = 88;

/** Each service has its own unit, so each one gets its own small chart. */
export function ConsumptionChart({ months, hasGas }: { months: Month[]; hasGas: boolean }) {
  const { t, quantity, monthYear, monthShort } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const shown = active ?? months.length - 1;
  const services: Service[] = hasGas ? ["energy", "water", "gas"] : ["energy", "water"];
  return (
    <div className="grid gap-x-8 gap-y-6 px-5 pb-5 md:grid-cols-3" onPointerLeave={() => setActive(null)}>
      {services.map((service) => {
        const top = Math.max(1, ...months.map((month) => month[service]));
        return (
          <figure key={service}>
            <figcaption className="mb-3 text-sm text-ink-2">
              {t(SERVICE[service])}{" "}
              <strong className="ml-1 text-base text-ink">
                {quantity(months[shown]![service])} {SERVICE_UNIT[service]}
              </strong>
              <span className="block text-ink-3">{monthYear(months[shown]!.period)}</span>
            </figcaption>
            <div className="flex border-b border-line">
              {months.map((month, index) => (
                <button
                  key={month.period}
                  type="button"
                  aria-label={`${t(SERVICE[service])}, ${monthYear(month.period)}: ${quantity(month[service])} ${SERVICE_UNIT[service]}`}
                  onPointerEnter={() => setActive(index)}
                  onFocus={() => setActive(index)}
                  onBlur={() => setActive(null)}
                  className="flex min-w-0 flex-1 items-end justify-center"
                  style={{ height: HEIGHT }}
                >
                  {month[service] > 0 && (
                    <span className={`w-[70%] max-w-6 rounded-t ${COLOR[service]} ${index === shown ? "" : "opacity-55"}`} style={{ height: Math.max(3, (month[service] / top) * HEIGHT) }} />
                  )}
                </button>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-xs text-ink-3" aria-hidden>
              <span>{monthShort(months[0]!.period)}</span>
              <span>{monthShort(months.at(-1)!.period)}</span>
            </div>
          </figure>
        );
      })}
    </div>
  );
}
