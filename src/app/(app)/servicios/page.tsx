import Link from "next/link";
import { MonthNav } from "@/components/month-nav";
import { SyncEpm } from "@/components/sync-epm";
import { Badge, PageHeader, Panel, TableScroll, buttonClass, textLink } from "@/components/ui";
import { addPeriods, periodOf } from "@/domain/dates";
import { pendingMail, utilitiesOverview } from "@/features/utilities";
import { getI18n, pageTitle } from "@/lib/language";
import { periodParam } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const generateMetadata = pageTitle("Servicios EPM");

export default async function UtilitiesPage({ searchParams }: PageProps<"/servicios">) {
  const { t, money, count } = await getI18n();
  const { ctx, role } = await requireSession();
  const closed = addPeriods(periodOf(ctx.today), -1);
  const min = addPeriods(closed, -23);
  const period = periodParam((await searchParams).mes, closed, min, closed);
  const rows = utilitiesOverview(ctx, period);
  return (
    <>
      <PageHeader
        title={t("Servicios EPM")}
        detail={t("Una factura por inmueble, repartida entre sus unidades según lo que marcó cada contador.")}
        actions={<MonthNav period={period} min={min} max={closed} href={(mes) => `/servicios?mes=${mes}`} />}
      />
      <SyncEpm waiting={pendingMail(ctx)} canSync={can(role, "utilities")} />
      <Panel title={t("Consumo de {month}, cobrado en {next}", { month: { month: period }, next: { month: addPeriods(period, 1) } })}>
        <TableScroll>
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("Inmueble")}</th>
                <th>{t("Factura EPM")}</th>
                <th className="num">{t("Total")}</th>
                <th>{t("Lecturas")}</th>
                <th>{t("Reparto")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ property, bill, missing, charged, chargeable }) => (
                <tr key={property.id}>
                  <td>
                    <Link href={`/inmuebles/${property.id}`} className={textLink}>
                      {property.name}
                    </Link>
                    <div className="text-ink-3">{t("Contrato EPM")} {property.epmContract}</div>
                  </td>
                  <td>
                    {bill ? (
                      <>
                        <Link href={`/servicios/${bill.id}`} className={textLink}>
                          {t("Ver factura")}
                        </Link>
                        <div className="text-ink-3">{bill.paidOn ? t("Pagada el {date}", { date: { date: bill.paidOn } }) : t("Vence el {date}", { date: { date: bill.dueOn } })}</div>
                      </>
                    ) : (
                      <Badge tone="warn">{t("Sin importar")}</Badge>
                    )}
                  </td>
                  <td className="num">{bill ? money(bill.total) : ""}</td>
                  <td>
                    {missing > 0 ? (
                      <Link href={`/servicios/lecturas?inmueble=${property.id}&mes=${period}`} className={buttonClass(can(role, "utilities") ? "primary" : "secondary", "sm")}>
                        {t("Faltan {n}", { n: missing })}
                      </Link>
                    ) : (
                      <Link href={`/servicios/lecturas?inmueble=${property.id}&mes=${period}`} className={textLink}>
                        {t("Completas")}
                      </Link>
                    )}
                  </td>
                  <td>{chargeable > 0 && charged === chargeable ? <Badge tone="good">{count(charged, "charge")}</Badge> : <Badge tone="calm">{chargeable === 0 ? t("Sin inquilinos") : t("Pendiente")}</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
    </>
  );
}
