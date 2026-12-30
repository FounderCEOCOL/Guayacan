import { asc } from "drizzle-orm";
import Link from "next/link";
import { SearchBox } from "@/components/search-box";
import { Badge, Empty, PageHeader, Panel, TableScroll, textLink } from "@/components/ui";
import { tenants } from "@/db/schema";
import { listContracts } from "@/features/contracts";
import { listCharges } from "@/features/ledger";
import { maskDocument } from "@/lib/format";
import { getI18n, pageTitle } from "@/lib/language";
import { fold, one } from "@/lib/params";
import { requireSession } from "@/lib/session";

export const generateMetadata = pageTitle("Inquilinos");

export default async function TenantsPage({ searchParams }: PageProps<"/inquilinos">) {
  const { t, money } = await getI18n();
  const { ctx } = await requireSession();
  const search = one((await searchParams).buscar).slice(0, 60);
  const contracts = listContracts(ctx.db, ctx.today);
  const debt = new Map<number, number>();
  for (const row of listCharges(ctx.db, { overdueOn: ctx.today })) debt.set(row.tenantId, (debt.get(row.tenantId) ?? 0) + row.balance);
  const rows = ctx.db
    .select()
    .from(tenants)
    .orderBy(asc(tenants.fullName))
    .all()
    .filter((tenant) => fold(`${tenant.fullName} ${tenant.occupation}`).includes(fold(search)))
    .map((tenant) => ({ tenant, contract: contracts.find((row) => row.tenant.id === tenant.id), debt: debt.get(tenant.id) ?? 0 }));
  return (
    <>
      <PageHeader title={t("Inquilinos")} detail={t("Los documentos se muestran incompletos para cuidar los datos personales.")} actions={<SearchBox placeholder={t("Buscar por nombre")} value={search} />} />
      <Panel>
        {rows.length === 0 ? (
          <div className="pt-5">
            <Empty>{t("Nadie coincide con «{search}».", { search })}</Empty>
          </div>
        ) : (
          <TableScroll>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("Nombre")}</th>
                  <th>{t("Contacto")}</th>
                  <th>{t("Unidad")}</th>
                  <th className="num">{t("Vencido")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ tenant, contract, debt: owed }) => (
                  <tr key={tenant.id}>
                    <td>
                      <Link href={`/inquilinos/${tenant.id}`} className={textLink}>
                        {tenant.fullName}
                      </Link>
                      <div className="text-ink-3">{maskDocument(tenant.documentNumber)}</div>
                    </td>
                    <td>
                      <span className="whitespace-nowrap">{tenant.phone}</span>
                      <div className="text-ink-3">{tenant.email}</div>
                    </td>
                    <td>
                      {contract && !contract.contract.moveOut ? (
                        <>
                          {contract.unit.code}
                          <div className="text-ink-3">{contract.property.name}</div>
                        </>
                      ) : (
                        <Badge tone="calm">{contract ? t("Anterior") : t("Sin contrato")}</Badge>
                      )}
                    </td>
                    <td className="num">{owed > 0 ? <strong className="font-medium text-brick-ink">{money(owed)}</strong> : <span className="text-ink-3">{t("Al día")}</span>}</td>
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
