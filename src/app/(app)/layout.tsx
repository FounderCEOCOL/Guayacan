import type { ReactNode } from "react";
import { LanguageButton } from "@/components/language";
import { Sidebar } from "@/components/shell";
import { getI18n } from "@/lib/language";
import { requireSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { t } = await getI18n();
  const { role } = await requireSession();
  return (
    <div className="lg:flex">
      <Sidebar role={role} />
      <div className="min-w-0 flex-1">
        <div className="no-print flex items-center justify-between gap-4 border-b border-line bg-bloom-soft px-4 py-1.5 text-sm text-bloom-ink sm:pr-5 sm:pl-8">
          <p>{t("Vista previa con personas, inmuebles y facturas inventados. Tus cambios solo los ves tú y se borran tras 2 horas sin uso.")}</p>
          <LanguageButton className="shrink-0" />
        </div>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
