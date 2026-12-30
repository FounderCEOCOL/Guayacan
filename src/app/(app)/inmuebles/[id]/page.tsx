import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createUnitAction } from "@/app/actions";
import { ContractBadge, UnitBadge } from "@/components/badges";
import { ActionForm, DialogButton, MoneyField, SelectField, TextField } from "@/components/form";
import { Empty, Facts, PageHeader, Panel, TableScroll, textLink } from "@/components/ui";
import { properties } from "@/db/schema";
import { listUnits } from "@/features/properties";
import { UNIT_KIND } from "@/lib/format";
import { getI18n, pageTitle } from "@/lib/language";
import { idParam } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const generateMetadata = pageTitle("Inmueble");

export default async function PropertyPage({ params }: PageProps<"/inmuebles/[id]">) {
  const { t, money } = await getI18n();
  const { ctx, role } = await requireSession();
  const property = ctx.db.select().from(properties).where(eq(properties.id, idParam((await params).id))).get();
  if (!property) notFound();
  const units = listUnits(ctx, property.id);
  const rent = units.reduce((sum, row) => sum + (row.contract?.current.monthlyRent ?? 0), 0);
  return (
    <>
      <PageHeader
        back={{ href: "/inmuebles", label: t("Inmuebles") }}
        title={property.name}
        detail={`${property.address}, ${property.neighborhood}`}
        actions={
          can(role, "properties") && (
            <DialogButton label={t("Nueva unidad")} title={t("Nueva unidad en {name}", { name: property.name })}>
              <ActionForm action={createUnitAction} submit={t("Crear unidad")}>
                <input type="hidden" name="propertyId" value={property.id} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField name="code" label={t("Nombre o número")} maxLength={20} />
                  <SelectField name="kind" label={t("Tipo")} options={Object.entries(UNIT_KIND).map(([kind, label]) => [kind, t(label)])} />
                  <TextField name="bedrooms" label={t("Habitaciones")} type="number" min={0} max={10} defaultValue={2} />
                  <TextField name="areaM2" label={t("Área (m²)")} type="number" min={8} />
                </div>
                <MoneyField name="listRent" label={t("Arriendo de referencia")} />
                <fieldset>
                  <legend className="mb-2 text-sm font-medium text-ink-2">{t("Lo que marcan hoy los contadores")}</legend>
                  <div className="grid grid-cols-3 gap-3">
                    <TextField name="energy" label={t("Energía")} type="number" min={0} defaultValue={0} />
                    <TextField name="water" label={t("Agua")} type="number" min={0} step={0.1} defaultValue={0} />
                    <TextField name="gas" label={t("Gas")} type="number" min={0} step={0.1} defaultValue={0} />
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
            [t("Comuna"), property.commune],
            [t("Estrato"), property.stratum],
            [t("Contrato EPM"), property.epmContract],
            [t("Arriendo al mes"), money(rent)],
          ]}
        />
      </Panel>
      <Panel title={t("Unidades")}>
        {units.length === 0 ? (
          <Empty>{t("Crea la primera unidad para poder arrendarla.")}</Empty>
        ) : (
          <TableScroll>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("Unidad")}</th>
                  <th>{t("Estado")}</th>
                  <th>{t("Inquilino")}</th>
                  <th>{t("Contrato")}</th>
                  <th className="num">{t("Arriendo")}</th>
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
                        {t(UNIT_KIND[unit.kind])}, {unit.areaM2} m²
                      </div>
                    </td>
                    <td>
                      <UnitBadge status={status} />
                    </td>
                    <td>{contract ? contract.tenant.fullName : <span className="text-ink-3">{t("Sin inquilino")}</span>}</td>
                    <td>
                      {contract && (
                        <>
                          <ContractBadge status={contract.status} />
                          <div className="mt-1 text-ink-3">{t("Hasta el {date}", { date: { date: contract.contract.plannedMoveOut ?? contract.terms.at(-1)!.endDate } })}</div>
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
