"use client";

import { useRef, useState, useTransition } from "react";
import { type FormState, confirmExitAction, quoteExitAction } from "@/app/actions";
import { ErrorText, FieldErrors, TextField, toast } from "@/components/form";
import { useI18n } from "@/components/language";
import { Panel, TableScroll, buttonClass } from "@/components/ui";
import type { MeterNow, Settlement } from "@/features/contracts";
import { CONCEPT, SERVICE, SERVICE_UNIT } from "@/lib/format";

export function ExitForm({ contractId, today, minDate, reason, meters }: { contractId: number; today: string; minDate: string; reason: string; meters: MeterNow[] }) {
  const { t, monthYear, money, say } = useI18n();
  const form = useRef<HTMLFormElement>(null);
  const [settlement, setSettlement] = useState<Settlement | null>(null);
  const [error, setError] = useState<FormState | null>(null);
  const [isPending, startTransition] = useTransition();

  const quote = () =>
    startTransition(async () => {
      const result = await quoteExitAction(new FormData(form.current!));
      setError(result.state.ok ? null : result.state);
      setSettlement(result.settlement ?? null);
    });
  const confirm = () =>
    startTransition(async () => {
      const result = await confirmExitAction(new FormData(form.current!));
      // Success navigates away; only a rejection comes back.
      if (result) {
        setError(result);
        setSettlement(null);
        toast(result.message);
      }
    });
  const older = settlement?.charges.filter((charge) => charge.id !== settlement.chargeId) ?? [];

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[2fr_3fr]">
      <Panel title={t("Entrega de la unidad")}>
        <form
          ref={form}
          noValidate
          className="space-y-4 px-5 pb-5"
          onChange={() => setSettlement(null)}
          onSubmit={(event) => {
            event.preventDefault();
            quote();
          }}
        >
          <FieldErrors value={error?.fields ?? {}}>
            <input type="hidden" name="id" value={contractId} />
            <TextField name="moveOut" label={t("Fecha de salida")} type="date" defaultValue={today} min={minDate} max={today} hint={t("Si todavía no ha salido, registra un preaviso.")} />
            <TextField name="reason" label={t("Motivo")} defaultValue={reason} maxLength={120} />
            <fieldset className="space-y-4">
              <legend className="mb-1 font-medium">{t("Lecturas al recibir")}</legend>
              {meters.map((meter) => (
                <TextField
                  key={meter.meterId}
                  name={`reading-${meter.meterId}`}
                  label={`${t(SERVICE[meter.service])} (${SERVICE_UNIT[meter.service]})`}
                  type="number"
                  step={meter.service === "energy" ? 1 : 0.1}
                  min={meter.lastValue}
                  hint={t("Última: {value}, el {date}", { value: { quantity: meter.lastValue }, date: { date: meter.lastReadOn } })}
                />
              ))}
            </fieldset>
          </FieldErrors>
          {error && <ErrorText>{error.message}</ErrorText>}
          <button type="submit" disabled={isPending} className={`${buttonClass(settlement ? "secondary" : "primary")} w-full`}>
            {isPending ? t("Calculando…") : t("Calcular liquidación")}
          </button>
        </form>
      </Panel>
      <Panel title={t("Liquidación")}>
        {!settlement ? (
          <p className="px-5 pb-6 text-[0.9375rem] text-ink-3">{t("Escribe la fecha y las lecturas para ver la cuenta final. Nada se guarda hasta que confirmes.")}</p>
        ) : (
          <>
            <TableScroll>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("Concepto")}</th>
                    <th>{t("Detalle")}</th>
                    <th className="num">{t("Valor")}</th>
                  </tr>
                </thead>
                <tbody>
                  {settlement.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        {t(CONCEPT[item.concept])}
                        <div className="text-ink-3">{monthYear(item.period)}</div>
                      </td>
                      <td className="text-ink-2">{say(item.detail)}</td>
                      <td className="num">{money(item.amount)}</td>
                    </tr>
                  ))}
                  {settlement.charges
                    .filter((charge) => charge.id === settlement.chargeId && charge.paid > 0)
                    .map((charge) => (
                      <tr key={charge.id}>
                        <td colSpan={2}>{t("Ya pagado este mes")}</td>
                        <td className="num">{money(-charge.paid)}</td>
                      </tr>
                    ))}
                  {older.map((charge) => (
                    <tr key={charge.id}>
                      <td colSpan={2}>{t("Saldo de {month}", { month: { month: charge.period } })}</td>
                      <td className="num">{money(charge.balance)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="text-base">
                    <td colSpan={2}>{settlement.balance < 0 ? "A favor del inquilino" : t("El inquilino debe")}</td>
                    <td className="num">{money(Math.abs(settlement.balance))}</td>
                  </tr>
                </tfoot>
              </table>
            </TableScroll>
            <div className="space-y-4 border-t border-line px-5 py-4">
              {settlement.estimatedUtilities > 0 && (
                <p className="text-sm text-ink-2">
                  {t("Los servicios de este mes se cobran con la última tarifa conocida, para cerrar la cuenta hoy. Si la factura de EPM llega distinta, la diferencia es del propietario.")}
                </p>
              )}
              <button type="button" disabled={isPending} onClick={confirm} className={`${buttonClass("danger")} w-full sm:w-auto`}>
                {isPending ? t("Guardando…") : t("Confirmar salida")}
              </button>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
