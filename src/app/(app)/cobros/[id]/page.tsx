import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { payAction, voidPaymentAction } from "@/app/actions";
import { CopyButton, PrintButton } from "@/components/buttons";
import { ActionForm, DialogButton, MoneyField, SelectField, TextField } from "@/components/form";
import { Badge, ChargeBadge, Empty, Notice, PageHeader, Panel, TableScroll, buttonClass, cx, textLink } from "@/components/ui";
import { PAYMENT_METHODS } from "@/db/schema";
import { addPeriods } from "@/domain/dates";
import { reminderText } from "@/features/billing";
import { chargeItemsOf, chargeState, listCharges, paymentsOf } from "@/features/ledger";
import { CONCEPT, PAYMENT_METHOD, capitalize, money, monthYear, quantity, rate, shortDate } from "@/lib/format";
import { idParam } from "@/lib/params";
import { can } from "@/lib/roles";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Cuenta de cobro" };

const UNIT_LABEL: Record<string, string> = { energy: "kWh", water: "m³", sewer: "m³", gas: "m³" };

export default async function ChargePage({ params, searchParams }: PageProps<"/cobros/[id]">) {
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
        back={{ href: `/cobros?mes=${charge.period}`, label: "Cobros" }}
        title={charge.isFinal ? "Liquidación de salida" : `Cuenta de cobro de ${monthYear(charge.period)}`}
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
            <CopyButton text={reminderText(ctx, charge.id)} label="Copiar mensaje" done="Mensaje copiado para WhatsApp" />
            <PrintButton />
            {charge.balance > 0 && can(role, "payments") && (
              <DialogButton label="Registrar pago" title="Registrar pago">
                <ActionForm action={payAction} submit="Guardar pago">
                  <input type="hidden" name="chargeId" value={charge.id} />
                  <MoneyField name="amount" label="Valor" defaultValue={charge.balance} hint={`Saldo: ${money(charge.balance)}. Un valor menor queda como abono.`} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField name="paidOn" label="Fecha" type="date" defaultValue={ctx.today} max={ctx.today} />
                    <SelectField name="method" label="Medio" options={PAYMENT_METHODS.map((method) => [method, PAYMENT_METHOD[method]])} />
                  </div>
                  <TextField name="reference" label="Referencia (opcional)" maxLength={40} />
                </ActionForm>
              </DialogButton>
            )}
          </>
        }
      />
      <div className="space-y-5">
        {justLeft && <Notice tone="good">Salida registrada. La unidad quedó en adecuación y esta es la cuenta final.</Notice>}
        {charge.services === "pending" && (
          <Notice tone="warn">
            Faltan los servicios de {monthYear(addPeriods(charge.period, -1))}. Se suman cuando estén la factura de EPM y las lecturas.{" "}
            <Link href={`/servicios?mes=${addPeriods(charge.period, -1)}`} className="font-medium underline">
              Ir a servicios
            </Link>
          </Notice>
        )}
        {olderTotal > 0 && (
          <Notice tone="bad">
            Además debe {money(olderTotal)} de{" "}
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
                  <th>Concepto</th>
                  <th>Detalle</th>
                  <th className="num">Cantidad</th>
                  <th className="num">Tarifa</th>
                  <th className="num">Valor</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const unit = UNIT_LABEL[item.concept];
                  return (
                    <tr key={item.id}>
                      <td className="font-medium">
                        {CONCEPT[item.concept]}
                        <div className="font-normal text-ink-3">{capitalize(monthYear(item.period))}</div>
                      </td>
                      <td className="text-ink-2">{item.detail}</td>
                      <td className="num">{unit ? `${quantity(item.quantity)} ${unit}` : item.quantity > 0 ? `${item.quantity} d` : ""}</td>
                      <td className="num">{unit ? rate(item.unitRate) : item.concept === "rent" ? `${money(item.unitRate)} al mes` : ""}</td>
                      <td className="num">{money(item.amount)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>Total</td>
                  <td className="num">{money(charge.total)}</td>
                </tr>
                {charge.paid > 0 && (
                  <tr>
                    <td colSpan={4}>Pagado</td>
                    <td className="num">{money(-charge.paid)}</td>
                  </tr>
                )}
                <tr className="text-base">
                  <td colSpan={4}>{charge.balance < 0 ? "Saldo a favor del inquilino" : `Saldo, vence el ${shortDate(charge.dueOn)}`}</td>
                  <td className="num">{money(Math.abs(charge.balance))}</td>
                </tr>
              </tfoot>
            </table>
          </TableScroll>
        </Panel>
        <Panel title="Pagos">
          {payments.length === 0 ? (
            <Empty>Todavía no hay pagos.</Empty>
          ) : (
            <TableScroll>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Medio</th>
                    <th>Referencia</th>
                    <th className="num">Valor</th>
                    <th className="no-print" />
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id} className={cx(payment.voidedOn && "text-ink-3")}>
                      <td>{shortDate(payment.paidOn)}</td>
                      <td>{PAYMENT_METHOD[payment.method]}</td>
                      <td>{payment.reference || "Sin referencia"}</td>
                      <td className={cx("num", payment.voidedOn && "line-through")}>{money(payment.amount)}</td>
                      <td className="no-print text-right">
                        {payment.voidedOn ? (
                          <Badge tone="calm">Anulado el {shortDate(payment.voidedOn)}</Badge>
                        ) : (
                          can(role, "voidPayments") && (
                            <DialogButton label="Anular" title="¿Anular este pago?" className={buttonClass("quiet", "sm")}>
                              <ActionForm action={voidPaymentAction} submit="Anular pago" variant="danger">
                                <input type="hidden" name="id" value={payment.id} />
                                <p className="text-ink-2">
                                  El pago de {money(payment.amount)} deja de contar y queda en el historial como anulado.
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
            Ver el contrato {charge.contractNumber}
          </Link>
        </p>
      </div>
    </>
  );
}
