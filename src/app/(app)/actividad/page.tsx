import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Badge, Empty, PageHeader, Panel, TableScroll, Tabs, textLink } from "@/components/ui";
import { activity } from "@/db/schema";
import type { Text } from "@/lib/i18n";
import { getI18n, pageTitle } from "@/lib/language";
import { one } from "@/lib/params";
import { ACTOR_LABEL } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const generateMetadata = pageTitle("Actividad");

const KINDS = { contract: "Contratos", payment: "Pagos", utilities: "Servicios", property: "Inmuebles", tenant: "Inquilinos" } as const satisfies Record<string, Text>;
type Kind = keyof typeof KINDS;

export default async function ActivityPage({ searchParams }: PageProps<"/actividad">) {
  const { t, say, shortDate } = await getI18n();
  const { ctx } = await requireSession();
  const wanted = one((await searchParams).tipo);
  const kind = Object.hasOwn(KINDS, wanted) ? (wanted as Kind) : null;
  const rows = ctx.db
    .select()
    .from(activity)
    .where(kind ? eq(activity.kind, kind) : undefined)
    .orderBy(desc(activity.happenedAt), desc(activity.id))
    .limit(100)
    .all();
  return (
    <>
      <PageHeader title={t("Actividad")} detail={t("Quién hizo qué y cuándo. Este registro no se puede editar.")} />
      <div className="mb-4">
        <Tabs label={t("Filtros")} items={[{ href: "/actividad", label: t("Todo"), active: !kind }, ...Object.entries(KINDS).map(([key, label]) => ({ href: `/actividad?tipo=${key}`, label: t(label), active: key === kind }))]} />
      </div>
      <Panel>
        {rows.length === 0 ? (
          <div className="pt-5">
            <Empty>{t("Sin actividad de este tipo.")}</Empty>
          </div>
        ) : (
          <TableScroll>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("Cuándo")}</th>
                  <th>{t("Qué pasó")}</th>
                  <th>{t("Quién")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap">
                      {shortDate(row.happenedAt)}
                      <div className="text-ink-3 tnum">{row.happenedAt.slice(11)}</div>
                    </td>
                    <td>
                      {row.link ? (
                        <Link href={row.link} className={textLink}>
                          {say(row.summary)}
                        </Link>
                      ) : (
                        say(row.summary)
                      )}
                    </td>
                    <td>
                      <Badge tone="calm">{t(ACTOR_LABEL[row.actor])}</Badge>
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
