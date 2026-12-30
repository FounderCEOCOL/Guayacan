import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { unitReadyAction } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { ConsumptionChart } from "@/components/consumption-chart";
import { ContractBadge, Empty, Facts, Notice, PageHeader, Panel, TableScroll, UnitBadge, buttonClass, textLink } from "@/components/ui";
import { addPeriods, periodOf } from "@/domain/dates";
import { listContracts, metersOf } from "@/features/contracts";
import { listUnits } from "@/features/properties";
import { unitConsumption } from "@/features/utilities";
import { SERVICE, SERVICE_UNIT, UNIT_KIND, money, plural, quantity, shortDate } from "@/lib/format";
import { idParam } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Unidad" };

export default async function UnitPage({ params }: PageProps<"/unidades/[id]">) {
  const { ctx, role } = await requireSession();
  const id = idParam((await params).id);
  const row = listUnits(ctx).find((item) => item.unit.id === id);
  if (!row) notFound();
  const { unit, property, contract, status } = row;
  const history = listContracts(ctx.db, ctx.today, { unitId: id });
  const closed = addPeriods(periodOf(ctx.today), -1);
  const consumption = unitConsumption(ctx, id, addPeriods(closed, -11), closed);
  return (
    <>
      <PageHeader
        back={{ href: `/inmuebles/${property.id}`, label: property.name }}
        title={`${UNIT_KIND[unit.kind]} ${unit.code.replace(/^(Local|Estudio) /, "")}`}
        detail={<UnitBadge status={status} />}
        actions={
          status === "ready" && can(role, "contracts") ? (
            <Link href={`/contratos/nuevo?unidad=${id}`} className={buttonClass()}>
              Crear contrato
            </Link>
          ) : status === "repair" && can(role, "properties") ? (
            <ActionForm action={unitReadyAction} submit="Marcar como lista" inline>
              <input type="hidden" name="id" value={id} />
            </ActionForm>
          ) : (
            contract && (
              <Link href={`/contratos/${contract.contract.id}`} className={buttonClass("secondary")}>
                Ver contrato
              </Link>
            )
          )
        }
      />
      <div className="space-y-5">
        {status === "repair" && <Notice tone="calm">El inquilino anterior ya salió. Cuando la unidad esté lista, márcala para poder arrendarla.</Notice>}
        <Panel>
          <Facts
            columns={4}
            items={[
              ["Inquilino", contract?.tenant.fullName ?? "Sin inquilino"],
              [contract ? "Arriendo actual" : "Arriendo de referencia", money(contract?.current.monthlyRent ?? unit.listRent)],
              ["Área", `${unit.areaM2} m²`],
              ["Habitaciones", unit.bedrooms || "No aplica"],
            ]}
          />
        </Panel>
        <Panel title="Consumo de los últimos 12 meses">
          <ConsumptionChart months={consumption} hasGas={unit.kind !== "commercial"} />
        </Panel>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Panel title="Contadores">
            <TableScroll>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Servicio</th>
                    <th>Serie</th>
                    <th className="num">Última lectura</th>
                  </tr>
                </thead>
                <tbody>
                  {metersOf(ctx.db, id).map((meter) => (
                    <tr key={meter.meterId}>
                      <td>{SERVICE[meter.service]}</td>
                      <td>{meter.serial}</td>
                      <td className="num">
                        {quantity(meter.lastValue)} {SERVICE_UNIT[meter.service]}
                        <div className="text-ink-3">{shortDate(meter.lastReadOn)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </Panel>
          <Panel title="Contratos de la unidad">
            {history.length === 0 ? (
              <Empty>Todavía no se ha arrendado.</Empty>
            ) : (
              <TableScroll>
                <table className="data-table">
                  <tbody>
                    {history.map((item) => (
                      <tr key={item.contract.id}>
                        <td>
                          <Link href={`/contratos/${item.contract.id}`} className={textLink}>
                            {item.tenant.fullName}
                          </Link>
                          <div className="text-ink-3">
                            {shortDate(item.contract.moveIn)} a {item.contract.moveOut ? shortDate(item.contract.moveOut) : "hoy"}
                          </div>
                        </td>
                        <td>
                          <ContractBadge status={item.status} />
                          <div className="mt-1 text-ink-3">{plural(item.terms.length - 1, "renovación", "renovaciones")}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
