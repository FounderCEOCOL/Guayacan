import type { ReactNode } from "react";
import { Sidebar } from "@/components/shell";
import { requireSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { role } = await requireSession();
  return (
    <div className="lg:flex">
      <Sidebar role={role} />
      <div className="min-w-0 flex-1">
        <p className="no-print border-b border-line bg-bloom-soft px-4 py-2 text-sm text-bloom-ink sm:px-8">
          Vista previa con personas, inmuebles y facturas inventados. Tus cambios solo los ves tú y se borran tras 2 horas sin uso.
        </p>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
