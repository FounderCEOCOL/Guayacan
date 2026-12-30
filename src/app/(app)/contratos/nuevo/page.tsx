import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Notice, PageHeader } from "@/components/ui";
import { tenants } from "@/db/schema";
import { addPeriods, periodOf } from "@/domain/dates";
import { missingReadings } from "@/features/billing";
import { listContracts, metersOf } from "@/features/contracts";
import { listUnits } from "@/features/properties";
import { one } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";
import { ContractForm } from "./contract-form";

export const metadata: Metadata = { title: "Nuevo contrato" };

export default async function NewContractPage({ searchParams }: PageProps<"/contratos/nuevo">) {
  const { ctx, role } = await requireSession();
  if (!can(role, "contracts")) redirect("/contratos");
  const previous = addPeriods(periodOf(ctx.today), -1);
  const units = listUnits(ctx)
    .filter((row) => row.status === "ready")
    .map(({ unit, property }) => ({
      id: unit.id,
      label: `${property.name}, ${unit.code}`,
      isCommercial: unit.kind === "commercial",
      listRent: unit.listRent,
      meters: metersOf(ctx.db, unit.id).map(({ meterId, service, lastValue }) => ({ meterId, service, lastValue })),
      blocked: missingReadings(ctx, property.id, previous) > 0,
    }));
  const busy = new Set(listContracts(ctx.db, ctx.today).filter((row) => !row.contract.moveOut).map((row) => row.tenant.id));
  const free = ctx.db.select({ id: tenants.id, name: tenants.fullName }).from(tenants).orderBy(asc(tenants.fullName)).all().filter((tenant) => !busy.has(tenant.id));
  const wanted = Number(one((await searchParams).unidad));
  return (
    <>
      <PageHeader back={{ href: "/contratos", label: "Contratos" }} title="Nuevo contrato" />
      {units.length === 0 ? (
        <Notice tone="calm">No hay unidades disponibles. Registra una salida o marca como lista una unidad en adecuación.</Notice>
      ) : (
        <ContractForm units={units} tenants={free} today={ctx.today} initialUnit={units.some((unit) => unit.id === wanted) ? wanted : units[0]!.id} />
      )}
    </>
  );
}
