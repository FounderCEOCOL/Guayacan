import type { Metadata } from "next";
import Link from "next/link";
import { MonthNav } from "@/components/month-nav";
import { SyncEpm } from "@/components/sync-epm";
import { Badge, PageHeader, Panel, TableScroll, buttonClass, textLink } from "@/components/ui";
import { addPeriods, periodOf } from "@/domain/dates";
import { pendingMail, utilitiesOverview } from "@/features/utilities";
import { money, monthYear, plural, shortDate } from "@/lib/format";
import { periodParam } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Servicios EPM" };

export default async function UtilitiesPage({ searchParams }: PageProps<"/servicios">) {
  const { ctx, role } = await requireSession();
  const closed = addPeriods(periodOf(ctx.today), -1);
  const min = addPeriods(closed, -23);
  const period = periodParam((await searchParams).mes, closed, min, closed);
  const rows = utilitiesOverview(ctx, period);
  return (
    <>
      <PageHeader
        title="Servicios EPM"
        detail="Una factura por inmueble, repartida entre sus unidades según lo que marcó cada contador."
        actions={<MonthNav period={period} min={min} max={closed} href={(mes) => `/servicios?mes=${mes}`} />}
      />
      <SyncEpm waiting={pendingMail(ctx)} canSync={can(role, "utilities")} />
      <Panel title={`Consumo de ${monthYear(period)}, cobrado en ${monthYear(addPeriods(period, 1))}`}>
        <TableScroll>
          <table className="data-table">
            <thead>
              <tr>
                <th>Inmueble</th>
                <th>Factura EPM</th>
                <th className="num">Total</th>
                <th>Lecturas</th>
                <th>Reparto</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ property, bill, missing, charged, chargeable }) => (
                <tr key={property.id}>
                  <td>
                    <Link href={`/inmuebles/${property.id}`} className={textLink}>
                      {property.name}
                    </Link>
                    <div className="text-ink-3">Contrato EPM {property.epmContract}</div>
                  </td>
                  <td>
                    {bill ? (
                      <>
                        <Link href={`/servicios/${bill.id}`} className={textLink}>
                          Ver factura
                        </Link>
                        <div className="text-ink-3">{bill.paidOn ? `Pagada el ${shortDate(bill.paidOn)}` : `Vence el ${shortDate(bill.dueOn)}`}</div>
                      </>
                    ) : (
                      <Badge tone="warn">Sin importar</Badge>
                    )}
                  </td>
                  <td className="num">{bill ? money(bill.total) : ""}</td>
                  <td>
                    {missing > 0 ? (
                      <Link href={`/servicios/lecturas?inmueble=${property.id}&mes=${period}`} className={buttonClass(can(role, "utilities") ? "primary" : "secondary", "sm")}>
                        Faltan {missing}
                      </Link>
                    ) : (
                      <Link href={`/servicios/lecturas?inmueble=${property.id}&mes=${period}`} className={textLink}>
                        Completas
                      </Link>
                    )}
                  </td>
                  <td>{chargeable > 0 && charged === chargeable ? <Badge tone="good">{plural(charged, "cobro", "cobros")}</Badge> : <Badge tone="calm">{chargeable === 0 ? "Sin inquilinos" : "Pendiente"}</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
    </>
  );
}
