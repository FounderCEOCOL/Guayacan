"use client";

import { useI18n } from "@/components/language";
import { buttonClass } from "@/components/ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { t } = useI18n();
  return (
    <main className="mx-auto max-w-md px-6 py-24">
      <h1 className="text-2xl font-semibold tracking-tight">{t("Algo falló al abrir esta página")}</h1>
      <p className="mt-2 text-ink-2">{t("Tus datos de la demo siguen ahí. Intenta de nuevo y, si se repite, reinicia los datos desde el menú.")}</p>
      <button type="button" onClick={reset} className={`${buttonClass()} mt-6`}>
        {t("Intentar de nuevo")}
      </button>
    </main>
  );
}
