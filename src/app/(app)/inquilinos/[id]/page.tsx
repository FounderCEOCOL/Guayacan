import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { updateTenantAction } from "@/app/actions";
import { ActionForm, DialogButton, TextField } from "@/components/form";
import { ChargeBadge, ContractBadge, Empty, Facts, PageHeader, Panel, TableScroll, buttonClass, textLink } from "@/components/ui";
import { tenants } from "@/db/schema";
import { listContracts } from "@/features/contracts";
import { chargeState, listCharges } from "@/features/ledger";
import { capitalize, maskDocument, money, monthYear, shortDate } from "@/lib/format";
import { idParam } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Inquilino" };

export default async function TenantPage({ params }: PageProps<"/inquilinos/[id]">) {
  const { ctx, role } = await requireSession();
  const tenant = ctx.db.select().from(tenants).where(eq(tenants.id, idParam((await params).id))).get();
  if (!tenant) notFound();
  const contracts = listContracts(ctx.db, ctx.today, { tenantId: tenant.id });
  const charges = listCharges(ctx.db, { tenantId: tenant.id });
  const settled = charges.filter((charge) => charge.balance <= 0).length;
  return (
    <>
      <PageHeader
        back={{ href: "/inquilinos", label: "Inquilinos" }}
        title={tenant.fullName}
        detail={tenant.occupation}
        actions={
          can(role, "contracts") && (
            <DialogButton label="Editar contacto" title="Editar contacto" className={buttonClass("secondary")}>
              <ActionForm action={updateTenantAction} submit="Guardar">
                <input type="hidden" name="id" value={tenant.id} />
                <TextField name="phone" label="Teléfono" defaultValue={tenant.phone} maxLength={20} />
                <TextField name="email" label="Correo" type="email" defaultValue={tenant.email} />
                <TextField name="occupation" label="Ocupación" defaultValue={tenant.occupation} maxLength={60} />
              </ActionForm>
            </DialogButton>
          )
        }
      />
      <div className="space-y-5">
        <Panel>
          <Facts
            columns={4}
            items={[
              ["Documento", maskDocument(tenant.documentNumber)],
              ["Teléfono", tenant.phone],
              ["Correo", tenant.email],
              ["Cobros pagados", charges.length > 0 ? `${settled} de ${charges.length}` : "Sin cobros"],
            ]}
          />
        </Panel>
        <Panel title="Contratos">
          {contracts.length === 0 ? (
            <Empty>No tiene contratos.</Empty>
          ) : (
            <TableScroll>
              <table className="data-table">
                <tbody>
                  {contracts.map((row) => (
                    <tr key={row.contract.id}>
                      <td>
                        <Link href={`/contratos/${row.contract.id}`} className={textLink}>
                          {row.property.name}, {row.unit.code}
                        </Link>
                        <div className="text-ink-3">{row.contract.number}</div>
                      </td>
                      <td>
                        {shortDate(row.contract.moveIn)} a {row.contract.moveOut ? shortDate(row.contract.moveOut) : "hoy"}
                      </td>
                      <td>
                        <ContractBadge status={row.status} />
                      </td>
                      <td className="num">{money(row.current.monthlyRent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          )}
        </Panel>
        {charges.length > 0 && (
          <Panel title="Últimos cobros">
            <TableScroll>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Mes</th>
                    <th className="num">Total</th>
                    <th className="num">Saldo</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {charges.slice(0, 12).map((charge) => (
                    <tr key={charge.id}>
                      <td>
                        <Link href={`/cobros/${charge.id}`} className={textLink}>
                          {capitalize(monthYear(charge.period))}
                        </Link>
                      </td>
                      <td className="num">{money(charge.total)}</td>
                      <td className="num">{money(charge.balance)}</td>
                      <td>
                        <ChargeBadge state={chargeState(charge, ctx.today)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </Panel>
        )}
      </div>
    </>
  );
}
