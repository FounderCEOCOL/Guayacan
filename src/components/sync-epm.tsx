"use client";

import { CircleCheck, CircleX, MailSearch } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { syncAction } from "@/app/actions";
import type { SyncResult } from "@/features/utilities";
import { toast } from "./form";
import { buttonClass } from "./ui";
import { useI18n } from "./language";

export function SyncEpm({ waiting, canSync }: { waiting: number; canSync: boolean }) {
  const { t, say } = useI18n();
  const [results, setResults] = useState<SyncResult[] | null>(null);
  const [isPending, startTransition] = useTransition();
  const sync = () =>
    startTransition(async () => {
      const response = await syncAction();
      if (!response.state.ok) return toast(response.state.message);
      setResults(response.results);
    });
  return (
    <section className="mb-5 rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-semibold">{t("Conexión con EPM")}</h2>
          <p className="mt-0.5 text-[0.9375rem] text-ink-2">
            {waiting === 0 ? t("El buzón está al día. No hay facturas nuevas.") : t("Hay {emails} con facturas por leer.", { emails: { count: waiting, noun: "email" } })}
          </p>
        </div>
        {canSync && (
          <button type="button" className={buttonClass(waiting > 0 ? "primary" : "secondary")} onClick={sync} disabled={isPending}>
            <MailSearch size={17} aria-hidden /> {isPending ? t("Leyendo el buzón…") : t("Importar facturas")}
          </button>
        )}
      </div>
      <p className="mt-2 text-sm text-ink-3">{t("Buzón simulado: la lectura de cada factura y sus validaciones son reales, la cuenta de EPM no.")}</p>
      {results !== null && (
        <ul className="mt-4 space-y-2 border-t border-line pt-4" role="status">
          {results.length === 0 && <li className="text-[0.9375rem] text-ink-2">{t("No había facturas nuevas.")}</li>}
          {results.map((result) => (
            <li key={result.messageId} className="flex items-start gap-2.5 text-[0.9375rem]">
              {result.status === "imported" ? <CircleCheck size={19} className="mt-0.5 shrink-0 text-paid" aria-label={t("Importada")} /> : <CircleX size={19} className="mt-0.5 shrink-0 text-brick" aria-label={t("Rechazada")} />}
              <span>
                <span className="block font-medium">
                  {result.status === "imported" ? t("Importada. ") : t("Apartada. ")}
                  {say(result.detail)}
                </span>
                <span className="block text-sm text-ink-3">{result.subject}</span>
                {result.billId && (
                  <Link href={`/servicios/${result.billId}`} className="text-sm font-medium text-brand hover:underline">
                    {t("Ver factura")}
                  </Link>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
