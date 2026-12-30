import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { payBillAction } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Badge, Notice, PageHeader, Panel, TableScroll, buttonClass, textLink } from "@/components/ui";
import { epmBills, properties } from "@/db/schema";
import type { Share } from "@/domain/allocation";
import { lineTotal, parseEpmBill } from "@/domain/epm-bill";
import { allocationFor, missingReadings } from "@/features/billing";
import { listContracts } from "@/features/contracts";
import { BILL_SECTION, SERVICE } from "@/lib/format";
import type { Text } from "@/lib/i18n";
import { getI18n, pageTitle } from "@/lib/language";
import { idParam } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const generateMetadata = pageTitle("Factura EPM");

const PARTS: { label: Text; color: string; of: (share: Share) => number }[] = [
  { label: "Energía", color: "bg-energy", of: (share) => share.energy },
  { label: "Agua y alcantarillado", color: "bg-water", of: (share) => share.water + share.sewer },
  { label: "Gas", color: "bg-gas", of: (share) => share.gas },
  { label: "Fijos, aseo y alumbrado", color: "bg-shared", of: (share) => share.fixed + share.cleaning + share.lighting },
];

export default async function BillPage({ params }: PageProps<"/servicios/[id]">) {
  const { t, monthYear, quantity, money, rate, count } = await getI18n();
  const { ctx, role } = await requireSession();
  const bill = ctx.db.select().from(epmBills).where(eq(epmBills.id, idParam((await params).id))).get();
  if (!bill) notFound();
  const property = ctx.db.select().from(properties).where(eq(properties.id, bill.propertyId)).get()!;
  const parsed = parseEpmBill(bill.rawText);
  const allocation = allocationFor(ctx, property.id, bill.period)?.allocation;
  const contracts = new Map(listContracts(ctx.db, ctx.today, { propertyId: property.id }).map((row) => [row.contract.id, row]));
  const missing = missingReadings(ctx, property.id, bill.period);
  const lines = allocation && [
    ...allocation.contracts.map((part) => {
      const row = contracts.get(part.contractId)!;
      return { key: String(part.contractId), name: `${row.unit.code}, ${row.tenant.fullName}`, note: count(part.days, "day"), share: part.share, total: part.total, consumption: part.consumption };
    }),
    { key: "owner", name: t("Propietario"), note: t("Zonas comunes y unidades vacías"), share: allocation.owner.share, total: allocation.owner.total, consumption: allocation.owner.consumption },
  ];
  const largest = Math.max(1, ...(lines ?? []).map((line) => line.total));

  return (
    <>
      <PageHeader
        back={{ href: `/servicios?mes=${bill.period}`, label: t("Servicios EPM") }}
        title={`${property.name}, ${monthYear(bill.period)}`}
        detail={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              {t("Factura {number}, vence el {date}", { number: bill.documentNumber, date: { date: bill.dueOn } })}
            </span>
            {bill.paidOn ? <Badge tone="good">{t("Pagada el {date}", { date: { date: bill.paidOn } })}</Badge> : <Badge tone="warn">{t("Por pagar")}</Badge>}
          </span>
        }
        actions={
          !bill.paidOn &&
          can(role, "utilities") && (
            <ActionForm action={payBillAction} submit={t("Marcar como pagada")} inline>
              <input type="hidden" name="id" value={bill.id} />
            </ActionForm>
          )
        }
      />
      <div className="space-y-5">
        {allocation && allocation.overMetered.length > 0 && (
          <Notice tone="warn">
            {t("Los contadores de las unidades suman más {services} que la factura. El costo se repartió sin pasar de lo que cobró EPM. Conviene revisar esas lecturas.", {
              services: allocation.overMetered.map((service) => t(SERVICE[service]).toLowerCase()).join(", "),
            })}
          </Notice>
        )}
        <Panel title={t("Reparto entre las unidades")}>
          {lines ? (
            <>
              <ul className="flex flex-wrap gap-x-5 gap-y-1 px-5 pb-3 text-sm text-ink-2">
                {PARTS.map((part) => (
                  <li key={part.label} className="flex items-center gap-2">
                    <i className={`size-2.5 rounded-[3px] ${part.color}`} /> {t(part.label)}
                  </li>
                ))}
              </ul>
              <TableScroll>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t("Quién paga")}</th>
                      <th className="num">{t("Energía")}</th>
                      <th className="num">{t("Agua")}</th>
                      <th className="num">{t("Gas")}</th>
                      <th className="min-w-44">{t("Composición")}</th>
                      <th className="num">{t("Total")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line) => (
                      <tr key={line.key} className={line.key === "owner" ? "bg-paper" : undefined}>
                        <td>
                          <span className="font-medium">{line.name}</span>
                          <div className="text-ink-3">{line.note}</div>
                        </td>
                        <td className="num">{quantity(line.consumption.energy)} kWh</td>
                        <td className="num">{quantity(line.consumption.water)} m³</td>
                        <td className="num">{quantity(line.consumption.gas)} m³</td>
                        <td className="align-middle!">
                          <span className="flex h-3 gap-0.5 overflow-hidden" style={{ width: `${(line.total / largest) * 100}%` }}>
                            {PARTS.map((part) => {
                              const value = part.of(line.share);
                              return value > 0 && <span key={part.label} title={`${t(part.label)}: ${money(value)}`} className={`${part.color} rounded-[2px]`} style={{ flexGrow: value, flexBasis: 0 }} />;
                            })}
                          </span>
                        </td>
                        <td className="num font-medium">{money(line.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={5}>{allocation!.total === bill.total ? t("Suma igual al total de la factura") : t("La suma no coincide con la factura")}</td>
                      <td className="num">{money(allocation!.total)}</td>
                    </tr>
                  </tfoot>
                </table>
              </TableScroll>
              <p className="border-t border-line px-5 py-4 text-sm text-ink-2">
                {t("Tarifas efectivas, con subsidio o contribución: energía {energy} por kWh, acueducto {water}, alcantarillado {sewer} y gas {gas} por m³. Los costos fijos se reparten por días habitados.", {
                  energy: rate(allocation!.rates.energy),
                  water: rate(allocation!.rates.water),
                  sewer: rate(allocation!.rates.sewer),
                  gas: rate(allocation!.rates.gas),
                })}
              </p>
            </>
          ) : (
            <div className="px-5 pb-5">
              <p className="text-[0.9375rem] text-ink-2">{t("Faltan {n} lecturas de contadores para repartir esta factura.", { n: missing })}</p>
              <Link href={`/servicios/lecturas?inmueble=${property.id}&mes=${bill.period}`} className={`${buttonClass()} mt-3`}>
                {t("Anotar lecturas")}
              </Link>
            </div>
          )}
        </Panel>
        <div className="grid items-start gap-5 xl:grid-cols-2">
          <Panel title={t("Datos leídos")}>
            <TableScroll>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("Concepto")}</th>
                    <th className="num">{t("Consumo")}</th>
                    <th className="num">{t("Tarifa")}</th>
                    <th className="num">{t("Valor")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(["energy", "water", "sewer", "gas"] as const).map((key) => {
                    const line = parsed[key];
                    const notes = [
                      line.adjustment !== 0 && `${line.adjustment < 0 ? t("Subsidio") : t("Contribución")} ${money(line.adjustment)}`,
                      line.fixed > 0 && `${t("Cargo fijo")} ${money(line.fixed)}`,
                    ].filter(Boolean);
                    return (
                      <tr key={key}>
                        <td>
                          {t(BILL_SECTION[key])}
                          {notes.length > 0 && <div className="text-ink-3">{notes.join(", ")}</div>}
                        </td>
                        <td className="num">
                          {quantity(line.consumption)} {key === "energy" ? "kWh" : "m³"}
                        </td>
                        <td className="num">{rate(line.unitRate)}</td>
                        <td className="num">{money(lineTotal(line))}</td>
                      </tr>
                    );
                  })}
                  <tr>
                    <td colSpan={3}>{t("Aseo")}</td>
                    <td className="num">{money(parsed.cleaning)}</td>
                  </tr>
                  <tr>
                    <td colSpan={3}>{t("Alumbrado público")}</td>
                    <td className="num">{money(parsed.lighting)}</td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>{t("Total")}</td>
                    <td className="num">{money(parsed.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </TableScroll>
          </Panel>
          <Panel title={t("Texto original")}>
            <pre className="max-h-[34rem] overflow-auto border-t border-line px-5 py-4 text-[0.8125rem] leading-relaxed text-ink-2">{bill.rawText}</pre>
          </Panel>
        </div>
        <p className="text-[0.9375rem]">
          <Link href={`/servicios/lecturas?inmueble=${property.id}&mes=${bill.period}`} className={textLink}>
            {t("Ver las lecturas de {month}", { month: { month: bill.period } })}
          </Link>
        </p>
      </div>
    </>
  );
}
