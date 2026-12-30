import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Notice, PageHeader, buttonClass } from "@/components/ui";
import { addPeriods, firstDay, maxDate, periodOf } from "@/domain/dates";
import { missingReadings } from "@/features/billing";
import { listContracts, metersOf } from "@/features/contracts";
import { monthYear } from "@/lib/format";
import { idParam } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";
import { ExitForm } from "./exit-form";

export const metadata: Metadata = { title: "Registrar salida" };

export default async function ExitPage({ params }: PageProps<"/contratos/[id]/salida">) {
  const { ctx, role } = await requireSession();
  const row = listContracts(ctx.db, ctx.today, { id: idParam((await params).id) })[0];
  if (!row) notFound();
  if (!can(role, "contracts") || row.contract.moveOut || row.contract.moveIn > ctx.today) redirect(`/contratos/${row.contract.id}`);
  const previous = addPeriods(periodOf(ctx.today), -1);
  const isBlocked = missingReadings(ctx, row.property.id, previous) > 0;
  return (
    <>
      <PageHeader
        back={{ href: `/contratos/${row.contract.id}`, label: `Contrato ${row.contract.number}` }}
        title={`Salida de ${row.tenant.fullName}`}
        detail={`${row.property.name}, ${row.unit.code}`}
      />
      {isBlocked ? (
        <div className="space-y-4">
          <Notice tone="warn">Faltan las lecturas de {monthYear(previous)} de este inmueble. Sin ellas no se puede separar el consumo de este inquilino.</Notice>
          <Link href={`/servicios/lecturas?inmueble=${row.property.id}&mes=${previous}`} className={buttonClass()}>
            Anotar lecturas
          </Link>
        </div>
      ) : (
        <ExitForm
          contractId={row.contract.id}
          today={ctx.today}
          minDate={maxDate(row.contract.moveIn, firstDay(periodOf(ctx.today)))}
          reason={row.contract.exitReason ?? ""}
          meters={metersOf(ctx.db, row.unit.id)}
        />
      )}
    </>
  );
}
