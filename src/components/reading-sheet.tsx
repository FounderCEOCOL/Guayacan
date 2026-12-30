"use client";

import { Wand2 } from "lucide-react";
import { useState } from "react";
import { saveReadingsAction } from "@/app/actions";
import type { SheetMeter, SheetRow } from "@/features/utilities";
import { SERVICE, SERVICE_UNIT, quantity } from "@/lib/format";
import { ActionForm } from "./form";
import { buttonClass, cx } from "./ui";

const step = (meter: SheetMeter) => (meter.service === "energy" ? 1 : 0.1);
const round = (value: number) => Math.round(value * 10) / 10;

/** What the number typed means, said before saving. */
function review(meter: SheetMeter, text: string): { used: string; warning: string } {
  if (text === "") return { used: "", warning: "" };
  const used = round(Number(text) - meter.previous);
  const label = `${quantity(used)} ${SERVICE_UNIT[meter.service]}`;
  if (used < 0) return { used: "", warning: "Menor que la anterior" };
  if (meter.average > 0 && used > meter.average * 2) return { used: label, warning: `Más del doble de lo normal (${quantity(meter.average)})` };
  return { used: label, warning: "" };
}

export function ReadingSheet({ propertyId, period, rows, locked }: { propertyId: number; period: string; rows: SheetRow[]; locked: boolean }) {
  const [values, setValues] = useState<Record<number, string>>(() =>
    Object.fromEntries(rows.flatMap((row) => row.meters.map((meter) => [meter.meterId, meter.value === null ? "" : String(meter.value)]))),
  );
  const isEmpty = rows.every((row) => row.meters.every((meter) => meter.value === null));
  const fillExample = () =>
    setValues(
      Object.fromEntries(
        rows.flatMap((row) =>
          row.meters.map((meter) => [meter.meterId, String(meter.service === "energy" ? Math.round(meter.previous + meter.average) : round(meter.previous + meter.average))]),
        ),
      ),
    );

  const table = (
    <div className="overflow-x-auto">
      <table className="data-table">
        <thead>
          <tr>
            <th>Unidad</th>
            {(["energy", "water", "gas"] as const).map((service) => (
              <th key={service}>
                {SERVICE[service]} ({SERVICE_UNIT[service]})
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.unitId}>
              <td>
                <span className="font-medium">{row.unitCode}</span>
                <div className="text-ink-3">{row.tenantName ?? "Vacía"}</div>
              </td>
              {(["energy", "water", "gas"] as const).map((service) => {
                const meter = row.meters.find((m) => m.service === service);
                if (!meter) return <td key={service} className="text-ink-3">No tiene</td>;
                const text = values[meter.meterId] ?? "";
                const { used, warning } = review(meter, text);
                return (
                  <td key={service} className="min-w-40">
                    {locked ? (
                      <span className="font-medium tnum">{quantity(Number(text))}</span>
                    ) : (
                      <input
                        type="number"
                        inputMode="decimal"
                        step={step(meter)}
                        min={0}
                        name={`reading-${meter.meterId}`}
                        aria-label={`${SERVICE[service]} de ${row.unitCode}`}
                        aria-invalid={warning.startsWith("Menor")}
                        className="control tnum"
                        value={text}
                        onChange={(event) => setValues({ ...values, [meter.meterId]: event.target.value })}
                      />
                    )}
                    <div className="mt-1 text-sm text-ink-3 tnum">
                      Anterior {quantity(meter.previous)}
                      {used && <span className="text-ink-2">, usó {used}</span>}
                    </div>
                    {warning && !locked && <div className={cx("text-sm", warning.startsWith("Menor") ? "text-brick-ink" : "text-bloom-ink")}>{warning}</div>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  if (locked) return table;
  return (
    <ActionForm action={saveReadingsAction} submit="Guardar lecturas" className="space-y-4 pb-5 [&>div:last-child]:px-5 [&>p]:mx-5">
      <input type="hidden" name="propertyId" value={propertyId} />
      <input type="hidden" name="period" value={period} />
      {isEmpty && (
        <div className="px-5">
          <button type="button" className={buttonClass("secondary", "sm")} onClick={fillExample}>
            <Wand2 size={15} aria-hidden /> Llenar con valores de ejemplo
          </button>
        </div>
      )}
      {table}
    </ActionForm>
  );
}
