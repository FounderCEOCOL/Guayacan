import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelNoticeAction, noticeAction, renewAction } from "@/app/actions";
import { ChargeBadge, ContractBadge } from "@/components/badges";
import { ActionForm, DialogButton, MoneyField, SelectField, TextField } from "@/components/form";
import { StayTimeline } from "@/components/stay-timeline";
import { Facts, Notice, PageHeader, Panel, TableScroll, buttonClass, textLink } from "@/components/ui";
import { meters, readings } from "@/db/schema";
import { addDays, addMonths, diffDays } from "@/domain/dates";
import { NOTICE_MONTHS, hasShortNotice, listContracts, renewalTerms } from "@/features/contracts";
import { chargeState, listCharges } from "@/features/ledger";
import { GUARANTEE, LEASE_KIND, SERVICE, SERVICE_UNIT } from "@/lib/format";
import { capitalize } from "@/lib/i18n";
import { getI18n, pageTitle } from "@/lib/language";
import { idParam, one } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const generateMetadata = pageTitle("Contrato");

export default async function ContractPage({ params, searchParams }: PageProps<"/contratos/[id]">) {
  const { t, shortDate, money, percent, quantity, monthYear } = await getI18n();
  const { ctx, role } = await requireSession();
  const id = idParam((await params).id);
  const row = listContracts(ctx.db, ctx.today, { id })[0];
  if (!row) notFound();
  const { contract, tenant, unit, property, terms, status } = row;
  const isLive = !contract.moveOut;
  const canEdit = can(role, "contracts") && isLive;
  const offer = canEdit ? renewalTerms(row, ctx.today) : null;
  const charges = listCharges(ctx.db, { contractId: id });
  const balance = charges.reduce((sum, charge) => sum + charge.balance, 0);
  const daysLeft = diffDays(ctx.today, terms.at(-1)!.endDate);

  // Entry readings carry no contract (that use is the owner's), so they are found by date.
  const handover = ctx.db
    .select({ kind: readings.kind, service: meters.service, value: readings.value, readOn: readings.readOn, contractId: readings.contractId })
    .from(readings)
    .innerJoin(meters, eq(meters.id, readings.meterId))
    .where(eq(meters.unitId, unit.id))
    .orderBy(asc(readings.readOn), asc(meters.id))
    .all()
    .filter((reading) => (reading.kind === "exit" && reading.contractId === id) || (reading.kind === "entry" && reading.readOn <= contract.moveIn));
  const lastEntry = handover.findLast((reading) => reading.kind === "entry")?.readOn;
  const entry = handover.filter((reading) => reading.kind === "entry" && reading.readOn === lastEntry);
  const exit = handover.filter((reading) => reading.kind === "exit");

  return (
    <>
      <PageHeader
        back={{ href: "/contratos", label: t("Contratos") }}
        title={t("Contrato {number}", { number: contract.number })}
        detail={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              {tenant.fullName}, {property.name} {unit.code}
            </span>
            <ContractBadge status={status} />
          </span>
        }
        actions={
          <>
            <Link href={`/contratos/${id}/documento`} className={buttonClass("secondary")}>
              {t("Documento")}
            </Link>
            {canEdit &&
              (contract.plannedMoveOut ? (
                <ActionForm action={cancelNoticeAction} submit={t("Cancelar preaviso")} variant="secondary" inline>
                  <input type="hidden" name="id" value={id} />
                </ActionForm>
              ) : (
                <DialogButton label={t("Registrar preaviso")} title={t("Registrar preaviso")} className={buttonClass("secondary")}>
                  <ActionForm action={noticeAction} submit={t("Guardar preaviso")}>
                    <input type="hidden" name="id" value={id} />
                    <TextField
                      name="plannedMoveOut"
                      label={t("¿Cuándo sale?")}
                      type="date"
                      min={addDays(ctx.today, 1)}
                      defaultValue={addMonths(ctx.today, NOTICE_MONTHS)}
                      hint={t("La Ley 820 pide avisar con {n} meses. Con menos tiempo puede haber indemnización.", { n: NOTICE_MONTHS })}
                    />
                    <TextField name="reason" label={t("Motivo")} maxLength={120} />
                  </ActionForm>
                </DialogButton>
              ))}
            {canEdit && contract.moveIn <= ctx.today && (
              <Link href={`/contratos/${id}/salida`} className={buttonClass("secondary")}>
                {t("Registrar salida")}
              </Link>
            )}
            {offer && (
              <DialogButton label={t("Renovar")} title={t("Renovar contrato")}>
                <ActionForm action={renewAction} submit={t("Renovar")}>
                  <input type="hidden" name="id" value={id} />
                  <p className="text-[0.9375rem] text-ink-2">
                    {t("El nuevo período empieza el {date}. Hoy paga {rent}.", { date: { date: offer.startDate }, rent: { money: offer.currentRent } })}
                  </p>
                  <MoneyField
                    name="monthlyRent"
                    label={t("Nuevo arriendo")}
                    defaultValue={offer.suggestedRent}
                    hint={
                      offer.maxRent === null
                        ? t("Comercial: el aumento se acuerda. El IPC de {year} fue {pct}.", { year: offer.cpiYear, pct: { percent: offer.cpiPct } })
                        : t("Máximo {max}, por el IPC de {year} ({pct}).", { max: { money: offer.maxRent }, year: offer.cpiYear, pct: { percent: offer.cpiPct } })
                    }
                  />
                  {!offer.cpiIsCurrent && <Notice tone="warn">{t("El IPC de {year} no está cargado todavía. Se usa el último publicado.", { year: offer.cpiYear + 1 })}</Notice>}
                  <SelectField name="months" label={t("Duración")} defaultValue={12} options={[6, 12, 24].map((n) => [n, t("{n} meses", { n })])} />
                </ActionForm>
              </DialogButton>
            )}
          </>
        }
      />
      <div className="space-y-5">
        {one((await searchParams).nuevo) === "1" && <Notice tone="good">{t("Contrato creado.")} {charges.length > 0 ? t("El primer cobro ya está listo, por los días de este mes.") : t("El primer cobro se crea el mes de la entrada.")}</Notice>}
        {status === "expiring" && (
          <Notice tone="warn">
            {t("Termina en {days}. Si nadie avisa, se prorroga con las mismas condiciones.", { days: { count: daysLeft, noun: "day" } })}
          </Notice>
        )}
        {status === "extended" && <Notice tone="warn">{t("El período terminó el {date} y sigue en prórroga automática, con el mismo arriendo.", { date: { date: terms.at(-1)!.endDate } })}</Notice>}
        {status === "leaving" && (
          <Notice tone="bad">
            {t("Avisó el {notice} que sale el {exit}. Motivo: {reason}.", { notice: { date: contract.noticeDate! }, exit: { date: contract.plannedMoveOut! }, reason: contract.exitReason! })}
            {hasShortNotice(contract.noticeDate!, contract.plannedMoveOut!) && ` ${t("Es menos de los {n} meses que pide la ley.", { n: NOTICE_MONTHS })}`}
          </Notice>
        )}
        <Panel title={t("Estadía")}>
          <StayTimeline moveIn={contract.moveIn} moveOut={contract.moveOut} plannedMoveOut={contract.plannedMoveOut} terms={terms} today={ctx.today} />
        </Panel>
        <Panel>
          <Facts
            columns={4}
            items={[
              [t("Inquilino"), <Link key="t" href={`/inquilinos/${tenant.id}`} className={textLink}>{tenant.fullName}</Link>],
              [t("Unidad"), <Link key="u" href={`/unidades/${unit.id}`} className={textLink}>{property.name}, {unit.code}</Link>],
              [t("Tipo"), t(LEASE_KIND[contract.kind])],
              [t("Personas"), contract.occupants],
              [t("Arriendo actual"), money(row.current.monthlyRent)],
              [t("Día de pago"), t("Día {n}", { n: contract.dueDay })],
              [t("Garantía"), `${t(GUARANTEE[contract.guarantee])}: ${contract.guaranteeDetail}`],
              contract.depositAmount > 0 ? [t("Depósito"), money(contract.depositAmount)] : [t("Saldo total"), money(balance)],
            ]}
          />
        </Panel>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Panel title={t("Períodos y aumentos")}>
            <TableScroll>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("Desde")}</th>
                    <th>{t("Hasta")}</th>
                    <th className="num">{t("Arriendo")}</th>
                    <th className="num">{t("Aumento")}</th>
                  </tr>
                </thead>
                <tbody>
                  {terms.map((term, index) => (
                    <tr key={term.id}>
                      <td className="whitespace-nowrap">{shortDate(term.startDate)}</td>
                      <td className="whitespace-nowrap">{shortDate(term.endDate)}</td>
                      <td className="num">{money(term.monthlyRent)}</td>
                      <td className="num">{index === 0 ? t("Inicial") : percent(term.increasePct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </Panel>
          <Panel title={t("Lecturas de entrega")}>
            <TableScroll>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("Contador")}</th>
                    <th className="num">{t("Entrada")}{lastEntry && `, ${shortDate(lastEntry)}`}</th>
                    <th className="num">{t("Salida")}{contract.moveOut && `, ${shortDate(contract.moveOut)}`}</th>
                  </tr>
                </thead>
                <tbody>
                  {entry.map((reading) => {
                    const out = exit.find((item) => item.service === reading.service);
                    return (
                      <tr key={reading.service}>
                        <td>{t(SERVICE[reading.service])}</td>
                        <td className="num">
                          {quantity(reading.value)} {SERVICE_UNIT[reading.service]}
                        </td>
                        <td className="num">{out ? `${quantity(out.value)} ${SERVICE_UNIT[out.service]}` : <span className="text-ink-3">{t("Al salir")}</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableScroll>
          </Panel>
        </div>
        <Panel title={t("Cobros")}>
          <TableScroll>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("Mes")}</th>
                  <th className="num">{t("Arriendo")}</th>
                  <th className="num">{t("Servicios")}</th>
                  <th className="num">{t("Pagado")}</th>
                  <th className="num">{t("Saldo")}</th>
                  <th>{t("Estado")}</th>
                </tr>
              </thead>
              <tbody>
                {charges.map((charge) => (
                  <tr key={charge.id}>
                    <td className="whitespace-nowrap">
                      <Link href={`/cobros/${charge.id}`} className={textLink}>
                        {capitalize(monthYear(charge.period))}
                      </Link>
                      {charge.isFinal && <div className="text-ink-3">{t("Liquidación")}</div>}
                    </td>
                    <td className="num">{money(charge.rent)}</td>
                    <td className="num">{charge.services === "pending" ? <span className="text-ink-3">{t("Por calcular")}</span> : money(charge.utilities)}</td>
                    <td className="num">{money(charge.paid)}</td>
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
      </div>
    </>
  );
}
