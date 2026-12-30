import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Empty, PageHeader, Panel, TableScroll, Tabs, textLink } from "@/components/ui";
import { activity } from "@/db/schema";
import { shortDate } from "@/lib/format";
import { one } from "@/lib/params";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Actividad" };

const KINDS = { contract: "Contratos", payment: "Pagos", utilities: "Servicios", property: "Inmuebles", tenant: "Inquilinos" } as const;
type Kind = keyof typeof KINDS;

export default async function ActivityPage({ searchParams }: PageProps<"/actividad">) {
  const { ctx } = await requireSession();
  const wanted = one((await searchParams).tipo);
  const kind = wanted in KINDS ? (wanted as Kind) : null;
  const rows = ctx.db
    .select()
    .from(activity)
    .where(kind ? eq(activity.kind, kind) : undefined)
    .orderBy(desc(activity.happenedAt), desc(activity.id))
    .limit(100)
    .all();
  return (
    <>
      <PageHeader title="Actividad" detail="Quién hizo qué y cuándo. Este registro no se puede editar." />
      <div className="mb-4">
        <Tabs items={[{ href: "/actividad", label: "Todo", active: !kind }, ...Object.entries(KINDS).map(([key, label]) => ({ href: `/actividad?tipo=${key}`, label, active: key === kind }))]} />
      </div>
      <Panel>
        {rows.length === 0 ? (
          <div className="pt-5">
            <Empty>Sin actividad de este tipo.</Empty>
          </div>
        ) : (
          <TableScroll>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Cuándo</th>
                  <th>Qué pasó</th>
                  <th>Quién</th>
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
                          {row.summary}
                        </Link>
                      ) : (
                        row.summary
                      )}
                    </td>
                    <td>
                      <Badge tone="calm">{row.actor}</Badge>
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
