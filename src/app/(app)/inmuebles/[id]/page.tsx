import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createUnitAction } from "@/app/actions";
import { ActionForm, DialogButton, MoneyField, SelectField, TextField } from "@/components/form";
import { ContractBadge, Empty, Facts, PageHeader, Panel, TableScroll, UnitBadge, textLink } from "@/components/ui";
import { properties } from "@/db/schema";
import { listUnits } from "@/features/properties";
import { UNIT_KIND, money, shortDate } from "@/lib/format";
import { idParam } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Inmueble" };

export default async function PropertyPage({ params }: PageProps<"/inmuebles/[id]">) {
  const { ctx, role } = await requireSession();
  const property = ctx.db.select().from(properties).where(eq(properties.id, idParam((await params).id))).get();
  if (!property) notFound();
  const units = listUnits(ctx, property.id);
  const rent = units.reduce((sum, row) => sum + (row.contract?.current.monthlyRent ?? 0), 0);
  return (
    <>
      <PageHeader
        back={{ href: "/inmuebles", label: "Inmuebles" }}
        title={property.name}
        detail={`${property.address}, ${property.neighborhood}`}
        actions={
          can(role, "properties") && (
            <DialogButton label="Nueva unidad" title={`Nueva unidad en ${property.name}`}>
              <ActionForm action={createUnitAction} submit="Crear unidad">
                <input type="hidden" name="propertyId" value={property.id} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField name="code" label="Nombre o número" maxLength={20} />
                  <SelectField name="kind" label="Tipo" options={Object.entries(UNIT_KIND)} />
                  <TextField name="bedrooms" label="Habitaciones" type="number" min={0} max={10} defaultValue={2} />
                  <TextField name="areaM2" label="Área (m²)" type="number" min={8} />
                </div>
                <MoneyField name="listRent" label="Arriendo de referencia" />
                <fieldset>
                  <legend className="mb-2 text-sm font-medium text-ink-2">Lo que marcan hoy los contadores</legend>
                  <div className="grid grid-cols-3 gap-3">
                    <TextField name="energy" label="Energía" type="number" min={0} defaultValue={0} />
                    <TextField name="water" label="Agua" type="number" min={0} step={0.1} defaultValue={0} />
                    <TextField name="gas" label="Gas" type="number" min={0} step={0.1} defaultValue={0} />
                  </div>
                </fieldset>
              </ActionForm>
            </DialogButton>
          )
        }
      />
      <Panel className="mb-5">
        <Facts
          columns={4}
          items={[
            ["Comuna", property.commune],
            ["Estrato", property.stratum],
            ["Contrato EPM", property.epmContract],
            ["Arriendo al mes", money(rent)],
          ]}
        />
      </Panel>
      <Panel title="Unidades">
        {units.length === 0 ? (
          <Empty>Crea la primera unidad para poder arrendarla.</Empty>
        ) : (
          <TableScroll>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Unidad</th>
                  <th>Estado</th>
                  <th>Inquilino</th>
                  <th>Contrato</th>
                  <th className="num">Arriendo</th>
                </tr>
              </thead>
              <tbody>
                {units.map(({ unit, contract, status }) => (
                  <tr key={unit.id}>
                    <td>
                      <Link href={`/unidades/${unit.id}`} className={textLink}>
                        {unit.code}
                      </Link>
                      <div className="text-ink-3">
                        {UNIT_KIND[unit.kind]}, {unit.areaM2} m²
                      </div>
                    </td>
                    <td>
                      <UnitBadge status={status} />
                    </td>
                    <td>{contract ? contract.tenant.fullName : <span className="text-ink-3">Sin inquilino</span>}</td>
                    <td>
                      {contract && (
                        <>
                          <ContractBadge status={contract.status} />
                          <div className="mt-1 text-ink-3">Hasta el {shortDate(contract.contract.plannedMoveOut ?? contract.terms.at(-1)!.endDate)}</div>
                        </>
                      )}
                    </td>
                    <td className="num">{money(contract?.current.monthlyRent ?? unit.listRent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
      </Panel>
    </>
  );
}
