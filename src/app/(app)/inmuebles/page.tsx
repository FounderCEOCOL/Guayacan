import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { createPropertyAction } from "@/app/actions";
import { ActionForm, DialogButton, SelectField, TextField } from "@/components/form";
import { PageHeader, Panel, TableScroll, UnitBadge, cx, textLink } from "@/components/ui";
import { properties } from "@/db/schema";
import { listUnits } from "@/features/properties";
import { money } from "@/lib/format";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Inmuebles" };

const COMMUNES = [
  "Popular", "Santa Cruz", "Manrique", "Aranjuez", "Castilla", "Doce de Octubre", "Robledo", "Villa Hermosa",
  "Buenos Aires", "La Candelaria", "Laureles-Estadio", "La América", "San Javier", "El Poblado", "Guayabal", "Belén",
];

export default async function PropertiesPage() {
  const { ctx, role } = await requireSession();
  const units = listUnits(ctx);
  const rows = ctx.db.select().from(properties).orderBy(asc(properties.name)).all();
  return (
    <>
      <PageHeader
        title="Inmuebles"
        detail={`${rows.length} inmuebles y ${units.length} unidades en Medellín`}
        actions={
          can(role, "properties") && (
            <DialogButton label="Nuevo inmueble" title="Nuevo inmueble">
              <ActionForm action={createPropertyAction} submit="Crear inmueble">
                <TextField name="name" label="Nombre" maxLength={60} />
                <TextField name="address" label="Dirección" maxLength={80} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField name="neighborhood" label="Barrio" maxLength={40} />
                  <SelectField name="commune" label="Comuna" options={COMMUNES.map((name, index) => [`Comuna ${index + 1}`, `${index + 1}. ${name}`])} />
                  <SelectField name="stratum" label="Estrato" defaultValue={3} options={[1, 2, 3, 4, 5, 6].map((n) => [n, String(n)])} />
                  <TextField name="epmContract" label="Contrato EPM" inputMode="numeric" maxLength={10} hint="Con él se asocian las facturas." />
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
                <th>Inmueble</th>
                <th>Barrio</th>
                <th>Estrato</th>
                <th>Unidades</th>
                <th className="num">Arriendo al mes</th>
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
                        {rented.length} de {own.length} arrendadas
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
      <Panel title="Unidades sin arrendar" className="mt-5">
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
