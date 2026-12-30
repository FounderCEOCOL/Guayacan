"use client";

import { useState } from "react";
import { createContractAction } from "@/app/actions";
import { ActionForm, MoneyField, SelectField, TextField } from "@/components/form";
import { Notice, Panel } from "@/components/ui";
import type { Service } from "@/domain/allocation";
import { addDays, endOfTerm, firstDay, isIsoDate, periodOf } from "@/domain/dates";
import { rentForPeriod } from "@/domain/proration";
import { GUARANTEE, SERVICE, SERVICE_UNIT, longDate, money, monthYear, plural, quantity } from "@/lib/format";

interface UnitOption {
  id: number;
  label: string;
  isCommercial: boolean;
  listRent: number;
  meters: { meterId: number; service: Service; lastValue: number }[];
  blocked: boolean;
}

export function ContractForm({ units, tenants, today, initialUnit }: { units: UnitOption[]; tenants: { id: number; name: string }[]; today: string; initialUnit: number }) {
  const [unitId, setUnitId] = useState(initialUnit);
  const [tenantId, setTenantId] = useState("new");
  const [moveIn, setMoveIn] = useState(today);
  const [months, setMonths] = useState(12);
  const unit = units.find((option) => option.id === unitId)!;
  const [rent, setRent] = useState(unit.listRent);
  const [guarantee, setGuarantee] = useState<keyof typeof GUARANTEE>(unit.isCommercial ? "deposit" : "cosigner");

  const isValid = isIsoDate(moveIn);
  const endDate = isValid ? endOfTerm(moveIn, months) : "";
  // The same function the server bills with.
  const first = isValid ? rentForPeriod(periodOf(moveIn), { moveIn, moveOut: null }, [{ startDate: moveIn, endDate, monthlyRent: rent }]) : null;
  const guaranteeHint = { cosigner: "Nombre del codeudor", insurance: "Número de póliza", deposit: "Condiciones" }[guarantee];

  return (
    <ActionForm action={createContractAction} submit="Crear contrato" className="space-y-5">
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Unidad e inquilino">
          <div className="space-y-4 px-5 pb-5">
            <SelectField
              name="unitId"
              label="Unidad disponible"
              value={unitId}
              onChange={(event) => {
                const next = units.find((option) => option.id === Number(event.target.value))!;
                setUnitId(next.id);
                setRent(next.listRent);
                setGuarantee(next.isCommercial ? "deposit" : "cosigner");
              }}
              options={units.map((option) => [option.id, option.label])}
            />
            {unit.blocked && <Notice tone="warn">Antes de recibir a alguien aquí, registra las lecturas del mes pasado en Servicios.</Notice>}
            <SelectField name="tenantId" label="Inquilino" value={tenantId} onChange={(event) => setTenantId(event.target.value)} options={[["new", "Persona nueva"], ...tenants.map((tenant): [number, string] => [tenant.id, tenant.name])]} />
            {tenantId === "new" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField name="fullName" label="Nombre completo" className="sm:col-span-2" maxLength={80} />
                <TextField name="documentNumber" label="Cédula" inputMode="numeric" maxLength={14} hint="Inventa una, es una demo." />
                <TextField name="phone" label="Teléfono" inputMode="tel" maxLength={20} />
                <TextField name="email" label="Correo" type="email" />
                <TextField name="occupation" label="Ocupación (opcional)" maxLength={60} />
              </div>
            )}
          </div>
        </Panel>
        <Panel title="Fechas y valor">
          <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
            <TextField name="moveIn" label="Fecha de entrada" type="date" value={moveIn} min={firstDay(periodOf(today))} max={addDays(today, 60)} onChange={(event) => setMoveIn(event.target.value)} />
            <SelectField name="months" label="Duración" value={months} onChange={(event) => setMonths(Number(event.target.value))} options={[6, 12, 24, 36].map((n) => [n, `${n} meses`])} />
            <MoneyField key={unitId} name="monthlyRent" label="Arriendo mensual" defaultValue={unit.listRent} onValue={setRent} />
            <SelectField name="dueDay" label="Día de pago" defaultValue={5} options={Array.from({ length: 30 }, (_, i) => [i + 1, `Día ${i + 1}`])} />
            <TextField name="occupants" label="Personas" type="number" min={1} max={12} defaultValue={2} />
            {first && (
              <dl className="rounded-lg bg-mist px-4 py-3 text-[0.9375rem] sm:col-span-2">
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-2">Termina</dt>
                  <dd className="font-medium">{longDate(endDate)}</dd>
                </div>
                <div className="mt-1 flex justify-between gap-4">
                  <dt className="text-ink-2">
                    Primer cobro, {monthYear(periodOf(moveIn))} ({plural(first.days, "día", "días")})
                  </dt>
                  <dd className="font-medium">{money(first.amount)}</dd>
                </div>
              </dl>
            )}
          </div>
        </Panel>
        <Panel title="Garantía">
          <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
            <SelectField
              name="guarantee"
              label="Tipo"
              value={guarantee}
              onChange={(event) => setGuarantee(event.target.value as keyof typeof GUARANTEE)}
              options={(["cosigner", "insurance", ...(unit.isCommercial ? (["deposit"] as const) : [])] as const).map((key) => [key, GUARANTEE[key]])}
            />
            <TextField key={guarantee} name="guaranteeDetail" label={guaranteeHint} maxLength={80} defaultValue={guarantee === "deposit" ? "Un mes de arriendo" : ""} />
            {guarantee === "deposit" && <MoneyField key={`deposit-${unitId}`} name="depositAmount" label="Valor del depósito" defaultValue={rent} />}
            {!unit.isCommercial && <p className="text-sm text-ink-3 sm:col-span-2">En vivienda no se puede pedir depósito en dinero (Ley 820 de 2003, artículo 16).</p>}
          </div>
        </Panel>
        <Panel title="Lecturas al entregar">
          <div className="grid gap-4 px-5 pb-5 sm:grid-cols-3" key={unitId}>
            {unit.meters.map((meter) => (
              <TextField
                key={meter.meterId}
                name={`reading-${meter.meterId}`}
                label={`${SERVICE[meter.service]} (${SERVICE_UNIT[meter.service]})`}
                type="number"
                min={meter.lastValue}
                step={meter.service === "energy" ? 1 : 0.1}
                defaultValue={meter.lastValue}
                hint={`Última: ${quantity(meter.lastValue)}`}
              />
            ))}
            <p className="text-sm text-ink-3 sm:col-span-3">Desde estas lecturas empieza a contar el consumo del inquilino.</p>
          </div>
        </Panel>
      </div>
    </ActionForm>
  );
}
