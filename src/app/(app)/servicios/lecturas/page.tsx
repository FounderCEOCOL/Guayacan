import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MonthNav } from "@/components/month-nav";
import { ReadingSheet } from "@/components/reading-sheet";
import { Notice, PageHeader, Panel, textLink } from "@/components/ui";
import { properties } from "@/db/schema";
import { addPeriods, lastDay, periodOf } from "@/domain/dates";
import { billOf } from "@/features/billing";
import { readingSheet, readingsLock } from "@/features/utilities";
import { capitalize } from "@/lib/i18n";
import { getI18n, pageTitle } from "@/lib/language";
import { idParam, one, periodParam } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const generateMetadata = pageTitle("Lecturas");

export default async function ReadingsPage({ searchParams }: PageProps<"/servicios/lecturas">) {
  const { t, longDate, monthYear } = await getI18n();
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
        back={{ href: `/servicios?mes=${period}`, label: t("Servicios EPM") }}
        title={t("Lecturas de {name}", { name: property.name })}
        detail={t("Contadores al {date}", { date: longDate(lastDay(period)) })}
        actions={<MonthNav period={period} min={min} max={closed} href={(mes) => `/servicios/lecturas?inmueble=${propertyId}&mes=${mes}`} />}
      />
      <div className="space-y-5">
        {lock && period === closed && <Notice tone="calm">{t(lock)} {t("Por eso no se pueden cambiar.")}</Notice>}
        {rows.length === 0 ? (
          <Notice tone="calm">{t("Este inmueble todavía no tenía contadores en {month}.", { month: { month: period } })}</Notice>
        ) : (
          <Panel title={capitalize(monthYear(period))}>
            <ReadingSheet key={`${propertyId}-${period}`} propertyId={propertyId} period={period} rows={rows} locked={lock !== null || !can(role, "utilities")} />
          </Panel>
        )}
        <p className="text-[0.9375rem]">
          {bill ? (
            <Link href={`/servicios/${bill.id}`} className={textLink}>
              {t("Ver la factura de EPM de {month}", { month: { month: period } })}
            </Link>
          ) : (
            <Link href="/servicios" className={textLink}>
              {t("La factura de EPM de {month} no se ha importado", { month: { month: period } })}
            </Link>
          )}
        </p>
      </div>
    </>
  );
}
