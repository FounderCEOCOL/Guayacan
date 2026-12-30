import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelNoticeAction, noticeAction, renewAction } from "@/app/actions";
import { ActionForm, DialogButton, MoneyField, SelectField, TextField } from "@/components/form";
import { StayTimeline } from "@/components/stay-timeline";
import { ChargeBadge, ContractBadge, Facts, Notice, PageHeader, Panel, TableScroll, buttonClass, textLink } from "@/components/ui";
import { meters, readings } from "@/db/schema";
import { addDays, addMonths, diffDays } from "@/domain/dates";
import { NOTICE_MONTHS, hasShortNotice, listContracts, renewalTerms } from "@/features/contracts";
import { chargeState, listCharges } from "@/features/ledger";
import { GUARANTEE, LEASE_KIND, SERVICE, SERVICE_UNIT, capitalize, money, monthYear, percent, plural, quantity, shortDate } from "@/lib/format";
import { idParam, one } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Contrato" };

export default async function ContractPage({ params, searchParams }: PageProps<"/contratos/[id]">) {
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
        back={{ href: "/contratos", label: "Contratos" }}
        title={`Contrato ${contract.number}`}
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
              Documento
            </Link>
            {canEdit &&
              (contract.plannedMoveOut ? (
                <ActionForm action={cancelNoticeAction} submit="Cancelar preaviso" variant="secondary" inline>
                  <input type="hidden" name="id" value={id} />
                </ActionForm>
              ) : (
                <DialogButton label="Registrar preaviso" title="Registrar preaviso" className={buttonClass("secondary")}>
                  <ActionForm action={noticeAction} submit="Guardar preaviso">
                    <input type="hidden" name="id" value={id} />
                    <TextField
                      name="plannedMoveOut"
                      label="¿Cuándo sale?"
                      type="date"
                      min={addDays(ctx.today, 1)}
                      defaultValue={addMonths(ctx.today, NOTICE_MONTHS)}
                      hint={`La Ley 820 pide avisar con ${NOTICE_MONTHS} meses. Con menos tiempo puede haber indemnización.`}
                    />
                    <TextField name="reason" label="Motivo" maxLength={120} />
                  </ActionForm>
                </DialogButton>
              ))}
            {canEdit && contract.moveIn <= ctx.today && (
              <Link href={`/contratos/${id}/salida`} className={buttonClass("secondary")}>
                Registrar salida
              </Link>
            )}
            {offer && (
              <DialogButton label="Renovar" title="Renovar contrato">
                <ActionForm action={renewAction} submit="Renovar">
                  <input type="hidden" name="id" value={id} />
                  <p className="text-[0.9375rem] text-ink-2">
                    El nuevo período empieza el {shortDate(offer.startDate)}. Hoy paga {money(offer.currentRent)}.
                  </p>
                  <MoneyField
                    name="monthlyRent"
                    label="Nuevo arriendo"
                    defaultValue={offer.suggestedRent}
                    hint={
                      offer.maxRent === null
                        ? `Comercial: el aumento se acuerda. El IPC de ${offer.cpiYear} fue ${percent(offer.cpiPct)}.`
                        : `Máximo ${money(offer.maxRent)}, por el IPC de ${offer.cpiYear} (${percent(offer.cpiPct)}).`
                    }
                  />
                  {!offer.cpiIsCurrent && <Notice tone="warn">El IPC de {offer.cpiYear + 1} no está cargado todavía. Se usa el último publicado.</Notice>}
                  <SelectField name="months" label="Duración" defaultValue={12} options={[6, 12, 24].map((n) => [n, `${n} meses`])} />
                </ActionForm>
              </DialogButton>
            )}
          </>
        }
      />
      <div className="space-y-5">
        {one((await searchParams).nuevo) === "1" && <Notice tone="good">Contrato creado. {charges.length > 0 ? "El primer cobro ya está listo, por los días de este mes." : "El primer cobro se crea el mes de la entrada."}</Notice>}
        {status === "expiring" && (
          <Notice tone="warn">
            Termina en {plural(daysLeft, "día", "días")}. Si nadie avisa, se prorroga con las mismas condiciones.
          </Notice>
        )}
        {status === "extended" && <Notice tone="warn">El período terminó el {shortDate(terms.at(-1)!.endDate)} y sigue en prórroga automática, con el mismo arriendo.</Notice>}
        {status === "leaving" && (
          <Notice tone="bad">
            Avisó el {shortDate(contract.noticeDate!)} que sale el {shortDate(contract.plannedMoveOut!)}. Motivo: {contract.exitReason}.
            {hasShortNotice(contract.noticeDate!, contract.plannedMoveOut!) && ` Es menos de los ${NOTICE_MONTHS} meses que pide la ley.`}
          </Notice>
        )}
        <Panel title="Estadía">
          <StayTimeline moveIn={contract.moveIn} moveOut={contract.moveOut} plannedMoveOut={contract.plannedMoveOut} terms={terms} today={ctx.today} />
        </Panel>
        <Panel>
          <Facts
            columns={4}
            items={[
              ["Inquilino", <Link key="t" href={`/inquilinos/${tenant.id}`} className={textLink}>{tenant.fullName}</Link>],
              ["Unidad", <Link key="u" href={`/unidades/${unit.id}`} className={textLink}>{property.name}, {unit.code}</Link>],
              ["Tipo", LEASE_KIND[contract.kind]],
              ["Personas", contract.occupants],
              ["Arriendo actual", money(row.current.monthlyRent)],
              ["Día de pago", `Día ${contract.dueDay}`],
              ["Garantía", `${GUARANTEE[contract.guarantee]}: ${contract.guaranteeDetail}`],
              contract.depositAmount > 0 ? ["Depósito", money(contract.depositAmount)] : ["Saldo total", money(balance)],
            ]}
          />
        </Panel>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Panel title="Períodos y aumentos">
            <TableScroll>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Desde</th>
                    <th>Hasta</th>
                    <th className="num">Arriendo</th>
                    <th className="num">Aumento</th>
                  </tr>
                </thead>
                <tbody>
                  {terms.map((term, index) => (
                    <tr key={term.id}>
                      <td className="whitespace-nowrap">{shortDate(term.startDate)}</td>
                      <td className="whitespace-nowrap">{shortDate(term.endDate)}</td>
                      <td className="num">{money(term.monthlyRent)}</td>
                      <td className="num">{index === 0 ? "Inicial" : percent(term.increasePct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </Panel>
          <Panel title="Lecturas de entrega">
            <TableScroll>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Contador</th>
                    <th className="num">Entrada{lastEntry && `, ${shortDate(lastEntry)}`}</th>
                    <th className="num">Salida{contract.moveOut && `, ${shortDate(contract.moveOut)}`}</th>
                  </tr>
                </thead>
                <tbody>
                  {entry.map((reading) => {
                    const out = exit.find((item) => item.service === reading.service);
                    return (
                      <tr key={reading.service}>
                        <td>{SERVICE[reading.service]}</td>
                        <td className="num">
                          {quantity(reading.value)} {SERVICE_UNIT[reading.service]}
                        </td>
                        <td className="num">{out ? `${quantity(out.value)} ${SERVICE_UNIT[out.service]}` : <span className="text-ink-3">Al salir</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableScroll>
          </Panel>
        </div>
        <Panel title="Cobros">
          <TableScroll>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mes</th>
                  <th className="num">Arriendo</th>
                  <th className="num">Servicios</th>
                  <th className="num">Pagado</th>
                  <th className="num">Saldo</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {charges.map((charge) => (
                  <tr key={charge.id}>
                    <td className="whitespace-nowrap">
                      <Link href={`/cobros/${charge.id}`} className={textLink}>
                        {capitalize(monthYear(charge.period))}
                      </Link>
                      {charge.isFinal && <div className="text-ink-3">Liquidación</div>}
                    </td>
                    <td className="num">{money(charge.rent)}</td>
                    <td className="num">{charge.services === "pending" ? <span className="text-ink-3">Por calcular</span> : money(charge.utilities)}</td>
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
