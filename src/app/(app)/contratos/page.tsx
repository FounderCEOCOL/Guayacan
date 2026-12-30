import Link from "next/link";
import { ContractBadge } from "@/components/badges";
import { SearchBox } from "@/components/search-box";
import { Empty, PageHeader, Panel, TableScroll, Tabs, buttonClass, textLink } from "@/components/ui";
import { type ContractRow, listContracts } from "@/features/contracts";
import { LEASE_KIND } from "@/lib/format";
import type { Text } from "@/lib/i18n";
import { getI18n, pageTitle } from "@/lib/language";
import { fold, one } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const generateMetadata = pageTitle("Contratos");

const VIEWS: Record<string, { label: Text; has: (row: ContractRow) => boolean }> = {
  vigentes: { label: "Vigentes", has: (row) => row.status !== "ended" },
  atender: { label: "Por atender", has: (row) => ["expiring", "extended", "leaving"].includes(row.status) },
  terminados: { label: "Terminados", has: (row) => row.status === "ended" },
};

export default async function ContractsPage({ searchParams }: PageProps<"/contratos">) {
  const { t, shortDate, money } = await getI18n();
  const { ctx, role } = await requireSession();
  const query = await searchParams;
  const view = Object.hasOwn(VIEWS, one(query.estado)) ? one(query.estado) : "vigentes";
  const search = one(query.buscar).slice(0, 60);
  const all = listContracts(ctx.db, ctx.today).filter((row) =>
    fold(`${row.tenant.fullName} ${row.contract.number} ${row.property.name} ${row.unit.code}`).includes(fold(search)),
  );
  const rows = all.filter(VIEWS[view]!.has);
  const link = (estado: string) => `/contratos?${new URLSearchParams({ estado, ...(search && { buscar: search }) })}`;
  return (
    <>
      <PageHeader
        title={t("Contratos")}
        actions={
          can(role, "contracts") && (
            <Link href="/contratos/nuevo" className={buttonClass()}>
              {t("Nuevo contrato")}
            </Link>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs label={t("Filtros")} items={Object.entries(VIEWS).map(([key, { label, has }]) => ({ href: link(key), label: t(label), active: key === view, count: all.filter(has).length }))} />
        <SearchBox placeholder={t("Buscar inquilino o unidad")} value={search} keep={{ estado: view }} />
      </div>
      <Panel>
        {rows.length === 0 ? (
          <div className="pt-5">
            <Empty>{search ? t("Nada coincide con «{search}» en esta lista.", { search }) : t("No hay contratos en esta lista.")}</Empty>
          </div>
        ) : (
          <TableScroll>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("Inquilino")}</th>
                  <th>{t("Unidad")}</th>
                  <th>{t("Entrada")}</th>
                  <th>{view === "terminados" ? t("Salida") : t("Termina")}</th>
                  <th className="num">{t("Arriendo")}</th>
                  <th>{t("Estado")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.contract.id}>
                    <td>
                      <Link href={`/contratos/${row.contract.id}`} className={textLink}>
                        {row.tenant.fullName}
                      </Link>
                      <div className="text-ink-3">
                        {row.contract.number}, {t(LEASE_KIND[row.contract.kind]).toLowerCase()}
                      </div>
                    </td>
                    <td>
                      {row.unit.code}
                      <div className="text-ink-3">{row.property.name}</div>
                    </td>
                    <td className="whitespace-nowrap">{shortDate(row.contract.moveIn)}</td>
                    <td className="whitespace-nowrap">
                      {shortDate(row.contract.moveOut ?? row.contract.plannedMoveOut ?? row.terms.at(-1)!.endDate)}
                      {row.contract.plannedMoveOut && !row.contract.moveOut && <div className="text-ink-3">{t("Salida anunciada")}</div>}
                    </td>
                    <td className="num">{money(row.current.monthlyRent)}</td>
                    <td>
                      <ContractBadge status={row.status} />
                    </td>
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
