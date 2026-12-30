import Link from "next/link";
import { notFound } from "next/navigation";
import { payAction, voidPaymentAction } from "@/app/actions";
import { ChargeBadge } from "@/components/badges";
import { CopyButton, PrintButton } from "@/components/buttons";
import { ActionForm, DialogButton, MoneyField, SelectField, TextField } from "@/components/form";
import { Badge, Empty, Notice, PageHeader, Panel, TableScroll, buttonClass, cx, textLink } from "@/components/ui";
import { PAYMENT_METHODS } from "@/db/schema";
import { addPeriods } from "@/domain/dates";
import { reminderText } from "@/features/billing";
import { chargeItemsOf, chargeState, listCharges, paymentsOf } from "@/features/ledger";
import { CONCEPT, PAYMENT_METHOD } from "@/lib/format";
import { capitalize } from "@/lib/i18n";
import { getI18n, pageTitle } from "@/lib/language";
import { idParam } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const generateMetadata = pageTitle("Cuenta de cobro");

const UNIT_LABEL: Record<string, string> = { energy: "kWh", water: "m³", sewer: "m³", gas: "m³" };

export default async function ChargePage({ params, searchParams }: PageProps<"/cobros/[id]">) {
  const i18n = await getI18n();
  const { t, monthYear, money, quantity, rate, shortDate, say } = i18n;
  const { ctx, role } = await requireSession();
  const charge = listCharges(ctx.db, { id: idParam((await params).id) })[0];
  if (!charge) notFound();
  const items = chargeItemsOf(ctx.db, charge.id);
  const payments = paymentsOf(ctx.db, charge.id);
  const state = chargeState(charge, ctx.today);
  const older = listCharges(ctx.db, { contractId: charge.contractId }).filter((row) => row.id !== charge.id && row.balance > 0);
  const olderTotal = older.reduce((sum, row) => sum + row.balance, 0);
  const justLeft = (await searchParams).salida === "1";

  return (
    <>
      <PageHeader
        back={{ href: `/cobros?mes=${charge.period}`, label: t("Cobros") }}
        title={charge.isFinal ? t("Liquidación de salida") : t("Cuenta de cobro de {month}", { month: { month: charge.period } })}
        detail={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              {charge.tenantName}, {charge.propertyName} {charge.unitCode}
            </span>
            <ChargeBadge state={state} />
          </span>
        }
        actions={
          <>
            <CopyButton text={reminderText(i18n, charge)} label={t("Copiar mensaje")} done={t("Mensaje copiado para WhatsApp")} />
            <PrintButton />
            {charge.balance > 0 && can(role, "payments") && (
              <DialogButton label={t("Registrar pago")} title={t("Registrar pago")}>
                <ActionForm action={payAction} submit={t("Guardar pago")}>
                  <input type="hidden" name="chargeId" value={charge.id} />
                  <MoneyField name="amount" label={t("Valor")} defaultValue={charge.balance} hint={t("Saldo: {amount}. Un valor menor queda como abono.", { amount: { money: charge.balance } })} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField name="paidOn" label={t("Fecha")} type="date" defaultValue={ctx.today} max={ctx.today} />
                    <SelectField name="method" label={t("Medio")} options={PAYMENT_METHODS.map((method) => [method, t(PAYMENT_METHOD[method])])} />
                  </div>
                  <TextField name="reference" label={t("Referencia (opcional)")} maxLength={40} />
                </ActionForm>
              </DialogButton>
            )}
          </>
        }
      />
      <div className="space-y-5">
        {justLeft && <Notice tone="good">{t("Salida registrada. La unidad quedó en adecuación y esta es la cuenta final.")}</Notice>}
        {charge.services === "pending" && (
          <Notice tone="warn">
            {t("Faltan los servicios de {month}. Se suman cuando estén la factura de EPM y las lecturas.", { month: { month: addPeriods(charge.period, -1) } })}{" "}
            <Link href={`/servicios?mes=${addPeriods(charge.period, -1)}`} className="font-medium underline">
              {t("Ir a servicios")}
            </Link>
          </Notice>
        )}
        {olderTotal > 0 && (
          <Notice tone="bad">
            {t("Además debe {amount} de", { amount: { money: olderTotal } })}{" "}
            {older.map((row, index) => (
              <span key={row.id}>
                {index > 0 && ", "}
                <Link href={`/cobros/${row.id}`} className="font-medium underline">
                  {monthYear(row.period)}
                </Link>
              </span>
            ))}
            .
          </Notice>
        )}
        <Panel>
          <TableScroll>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("Concepto")}</th>
                  <th>{t("Detalle")}</th>
                  <th className="num">{t("Cantidad")}</th>
                  <th className="num">{t("Tarifa")}</th>
                  <th className="num">{t("Valor")}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const unit = UNIT_LABEL[item.concept];
                  return (
                    <tr key={item.id}>
                      <td className="font-medium">
                        {t(CONCEPT[item.concept])}
                        <div className="font-normal text-ink-3">{capitalize(monthYear(item.period))}</div>
                      </td>
                      <td className="text-ink-2">{say(item.detail)}</td>
                      <td className="num">{unit ? `${quantity(item.quantity)} ${unit}` : item.quantity > 0 ? `${item.quantity} d` : ""}</td>
                      <td className="num">{unit ? rate(item.unitRate) : item.concept === "rent" ? t("{amount} al mes", { amount: { money: item.unitRate } }) : ""}</td>
                      <td className="num">{money(item.amount)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>{t("Total")}</td>
                  <td className="num">{money(charge.total)}</td>
                </tr>
                {charge.paid > 0 && (
                  <tr>
                    <td colSpan={4}>{t("Pagado")}</td>
                    <td className="num">{money(-charge.paid)}</td>
                  </tr>
                )}
                <tr className="text-base">
                  <td colSpan={4}>{charge.balance < 0 ? t("Saldo a favor del inquilino") : t("Saldo, vence el {date}", { date: { date: charge.dueOn } })}</td>
                  <td className="num">{money(Math.abs(charge.balance))}</td>
                </tr>
              </tfoot>
            </table>
          </TableScroll>
        </Panel>
        <Panel title={t("Pagos")}>
          {payments.length === 0 ? (
            <Empty>{t("Todavía no hay pagos.")}</Empty>
          ) : (
            <TableScroll>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("Fecha")}</th>
                    <th>{t("Medio")}</th>
                    <th>{t("Referencia")}</th>
                    <th className="num">{t("Valor")}</th>
                    <th className="no-print" />
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id} className={cx(payment.voidedOn && "text-ink-3")}>
                      <td>{shortDate(payment.paidOn)}</td>
                      <td>{t(PAYMENT_METHOD[payment.method])}</td>
                      <td>{payment.reference || t("Sin referencia")}</td>
                      <td className={cx("num", payment.voidedOn && "line-through")}>{money(payment.amount)}</td>
                      <td className="no-print text-right">
                        {payment.voidedOn ? (
                          <Badge tone="calm">{t("Anulado el {date}", { date: { date: payment.voidedOn } })}</Badge>
                        ) : (
                          can(role, "voidPayments") && (
                            <DialogButton label={t("Anular")} title={t("¿Anular este pago?")} className={buttonClass("quiet", "sm")}>
                              <ActionForm action={voidPaymentAction} submit={t("Anular pago")} variant="danger">
                                <input type="hidden" name="id" value={payment.id} />
                                <p className="text-ink-2">
                                  {t("El pago de {amount} deja de contar y queda en el historial como anulado.", { amount: { money: payment.amount } })}
                                </p>
                              </ActionForm>
                            </DialogButton>
                          )
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          )}
        </Panel>
        <p className="no-print text-[0.9375rem]">
          <Link href={`/contratos/${charge.contractId}`} className={textLink}>
            {t("Ver el contrato {number}", { number: charge.contractNumber })}
          </Link>
        </p>
      </div>
    </>
  );
}
