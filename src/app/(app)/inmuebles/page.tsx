import { asc } from "drizzle-orm";
import Link from "next/link";
import { createPropertyAction } from "@/app/actions";
import { UnitBadge } from "@/components/badges";
import { ActionForm, DialogButton, SelectField, TextField } from "@/components/form";
import { PageHeader, Panel, TableScroll, cx, textLink } from "@/components/ui";
import { properties } from "@/db/schema";
import { listUnits } from "@/features/properties";
import { getI18n, pageTitle } from "@/lib/language";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const generateMetadata = pageTitle("Inmuebles");

const COMMUNES = [
  "Popular", "Santa Cruz", "Manrique", "Aranjuez", "Castilla", "Doce de Octubre", "Robledo", "Villa Hermosa",
  "Buenos Aires", "La Candelaria", "Laureles-Estadio", "La América", "San Javier", "El Poblado", "Guayabal", "Belén",
];

export default async function PropertiesPage() {
  const { t, money } = await getI18n();
  const { ctx, role } = await requireSession();
  const units = listUnits(ctx);
  const rows = ctx.db.select().from(properties).orderBy(asc(properties.name)).all();
  return (
    <>
      <PageHeader
        title={t("Inmuebles")}
        detail={t("{properties} inmuebles y {units} unidades en Medellín", { properties: rows.length, units: units.length })}
        actions={
          can(role, "properties") && (
            <DialogButton label={t("Nuevo inmueble")} title={t("Nuevo inmueble")}>
              <ActionForm action={createPropertyAction} submit={t("Crear inmueble")}>
                <TextField name="name" label={t("Nombre")} maxLength={60} />
                <TextField name="address" label={t("Dirección")} maxLength={80} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField name="neighborhood" label={t("Barrio")} maxLength={40} />
                  <SelectField name="commune" label={t("Comuna")} options={COMMUNES.map((name, index) => [`Comuna ${index + 1}`, `${index + 1}. ${name}`])} />
                  <SelectField name="stratum" label={t("Estrato")} defaultValue={3} options={[1, 2, 3, 4, 5, 6].map((n) => [n, String(n)])} />
                  <TextField name="epmContract" label={t("Contrato EPM")} inputMode="numeric" maxLength={10} hint={t("Con él se asocian las facturas.")} />
                </div>
              </ActionForm>
            </DialogButton>
          )
        }
      />
      <Panel>
        <TableScroll>
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("Inmueble")}</th>
                <th>{t("Barrio")}</th>
                <th>{t("Estrato")}</th>
                <th>{t("Unidades")}</th>
                <th className="num">{t("Arriendo al mes")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((property) => {
                const own = units.filter((row) => row.property.id === property.id);
                const rented = own.filter((row) => row.contract);
                return (
                  <tr key={property.id}>
                    <td>
                      <Link href={`/inmuebles/${property.id}`} className={textLink}>
                        {property.name}
                      </Link>
                      <div className="text-ink-3">{property.address}</div>
                    </td>
                    <td>
                      {property.neighborhood}
                      <div className="text-ink-3">{property.commune}</div>
                    </td>
                    <td>{property.stratum}</td>
                    <td>
                      <span className="flex items-center gap-1" aria-hidden>
                        {own.map((row) => (
                          <span
                            key={row.unit.id}
                            title={row.unit.code}
                            className={cx("h-4 w-3 rounded-[3px]", { rented: "bg-paid", leaving: "bg-owed", ready: "border-2 border-water", repair: "bg-line" }[row.status])}
                          />
                        ))}
                      </span>
                      <span className="text-ink-3">
                        {t("{a} de {b} arrendadas", { a: rented.length, b: own.length })}
                      </span>
                    </td>
                    <td className="num">{money(rented.reduce((sum, row) => sum + row.contract!.current.monthlyRent, 0))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
      <Panel title={t("Unidades sin arrendar")} className="mt-5">
        <TableScroll>
          <table className="data-table">
            <tbody>
              {units
                .filter((row) => !row.contract)
                .map((row) => (
                  <tr key={row.unit.id}>
                    <td>
                      <Link href={`/unidades/${row.unit.id}`} className={textLink}>
                        {row.property.name}, {row.unit.code}
                      </Link>
                    </td>
                    <td>
                      <UnitBadge status={row.status} />
                    </td>
                    <td className="num">{money(row.unit.listRent)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
    </>
  );
}
