import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MonthNav } from "@/components/month-nav";
import { ReadingSheet } from "@/components/reading-sheet";
import { Notice, PageHeader, Panel, textLink } from "@/components/ui";
import { properties } from "@/db/schema";
import { addPeriods, lastDay, periodOf } from "@/domain/dates";
import { billOf } from "@/features/billing";
import { readingSheet, readingsLock } from "@/features/utilities";
import { capitalize, longDate, monthYear } from "@/lib/format";
import { idParam, one, periodParam } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Lecturas" };

export default async function ReadingsPage({ searchParams }: PageProps<"/servicios/lecturas">) {
  const { ctx, role } = await requireSession();
  const query = await searchParams;
  const propertyId = idParam(one(query.inmueble));
  const property = ctx.db.select().from(properties).where(eq(properties.id, propertyId)).get();
  if (!property) notFound();
  const closed = addPeriods(periodOf(ctx.today), -1);
  const min = addPeriods(closed, -23);
  const period = periodParam(query.mes, closed, min, closed);
  const lock = readingsLock(ctx, propertyId, period);
  const rows = readingSheet(ctx, propertyId, period);
  const bill = billOf(ctx, propertyId, period);
  return (
    <>
      <PageHeader
        back={{ href: `/servicios?mes=${period}`, label: "Servicios EPM" }}
        title={`Lecturas de ${property.name}`}
        detail={`Contadores al ${longDate(lastDay(period))}`}
        actions={<MonthNav period={period} min={min} max={closed} href={(mes) => `/servicios/lecturas?inmueble=${propertyId}&mes=${mes}`} />}
      />
      <div className="space-y-5">
        {lock && period === closed && <Notice tone="calm">{lock} Por eso no se pueden cambiar.</Notice>}
        {rows.length === 0 ? (
          <Notice tone="calm">Este inmueble todavía no tenía contadores en {monthYear(period)}.</Notice>
        ) : (
          <Panel title={capitalize(monthYear(period))}>
            <ReadingSheet key={`${propertyId}-${period}`} propertyId={propertyId} period={period} rows={rows} locked={lock !== null || !can(role, "utilities")} />
          </Panel>
        )}
        <p className="text-[0.9375rem]">
          {bill ? (
            <Link href={`/servicios/${bill.id}`} className={textLink}>
              Ver la factura de EPM de {monthYear(period)}
            </Link>
          ) : (
            <Link href="/servicios" className={textLink}>
              La factura de EPM de {monthYear(period)} no se ha importado
            </Link>
          )}
        </p>
      </div>
    </>
  );
}
