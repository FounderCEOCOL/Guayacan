import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { updateTenantAction } from "@/app/actions";
import { ChargeBadge, ContractBadge } from "@/components/badges";
import { ActionForm, DialogButton, TextField } from "@/components/form";
import { Empty, Facts, PageHeader, Panel, TableScroll, buttonClass, textLink } from "@/components/ui";
import { tenants } from "@/db/schema";
import { listContracts } from "@/features/contracts";
import { chargeState, listCharges } from "@/features/ledger";
import { maskDocument } from "@/lib/format";
import { capitalize } from "@/lib/i18n";
import { getI18n, pageTitle } from "@/lib/language";
import { idParam } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const generateMetadata = pageTitle("Inquilino");

export default async function TenantPage({ params }: PageProps<"/inquilinos/[id]">) {
  const { t, money, monthYear } = await getI18n();
  const { ctx, role } = await requireSession();
  const tenant = ctx.db.select().from(tenants).where(eq(tenants.id, idParam((await params).id))).get();
  if (!tenant) notFound();
  const contracts = listContracts(ctx.db, ctx.today, { tenantId: tenant.id });
  const charges = listCharges(ctx.db, { tenantId: tenant.id });
  const settled = charges.filter((charge) => charge.balance <= 0).length;
  return (
    <>
      <PageHeader
        back={{ href: "/inquilinos", label: t("Inquilinos") }}
        title={tenant.fullName}
        detail={tenant.occupation}
        actions={
          can(role, "contracts") && (
            <DialogButton label={t("Editar contacto")} title={t("Editar contacto")} className={buttonClass("secondary")}>
              <ActionForm action={updateTenantAction} submit={t("Guardar")}>
                <input type="hidden" name="id" value={tenant.id} />
                <TextField name="phone" label={t("Teléfono")} defaultValue={tenant.phone} maxLength={20} />
                <TextField name="email" label={t("Correo")} type="email" defaultValue={tenant.email} />
                <TextField name="occupation" label={t("Ocupación")} defaultValue={tenant.occupation} maxLength={60} />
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
              [t("Documento"), maskDocument(tenant.documentNumber)],
              [t("Teléfono"), tenant.phone],
              [t("Correo"), tenant.email],
              [t("Cobros pagados"), charges.length > 0 ? t("{a} de {b}", { a: settled, b: charges.length }) : t("Sin cobros")],
            ]}
          />
        </Panel>
        <Panel title={t("Contratos")}>
          {contracts.length === 0 ? (
            <Empty>{t("No tiene contratos.")}</Empty>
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
                        {t("{from} a {to}", { from: { date: row.contract.moveIn }, to: row.contract.moveOut ? { date: row.contract.moveOut } : t("hoy") })}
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
          <Panel title={t("Últimos cobros")}>
            <TableScroll>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("Mes")}</th>
                    <th className="num">{t("Total")}</th>
                    <th className="num">{t("Saldo")}</th>
                    <th>{t("Estado")}</th>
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
