"use client";

import type { ContractStatus } from "@/features/contracts";
import type { ChargeState } from "@/features/ledger";
import type { UnitStatus } from "@/features/properties";
import type { Text } from "@/lib/i18n";
import { useI18n } from "./language";
import { Badge, type Tone } from "./ui";

function StatusBadge<S extends string>({ of, status }: { of: Record<S, [Tone, Text]>; status: S }) {
  const { t } = useI18n();
  const [tone, label] = of[status];
  return <Badge tone={tone}>{t(label)}</Badge>;
}

const CHARGE: Record<ChargeState, [Tone, Text]> = {
  paid: ["good", "Pagado"],
  partial: ["warn", "Abonado"],
  pending: ["calm", "Por pagar"],
  overdue: ["bad", "Vencido"],
  credit: ["info", "Saldo a favor"],
  awaiting: ["warn", "Faltan servicios"],
};
export const ChargeBadge = ({ state }: { state: ChargeState }) => <StatusBadge of={CHARGE} status={state} />;

const CONTRACT: Record<ContractStatus, [Tone, Text]> = {
  scheduled: ["info", "Por iniciar"],
  active: ["good", "Vigente"],
  expiring: ["warn", "Por vencer"],
  extended: ["warn", "Prórroga automática"],
  leaving: ["bad", "Con preaviso"],
  ended: ["calm", "Terminado"],
};
export const ContractBadge = ({ status }: { status: ContractStatus }) => <StatusBadge of={CONTRACT} status={status} />;

const UNIT: Record<UnitStatus, [Tone, Text]> = {
  rented: ["good", "Arrendada"],
  leaving: ["warn", "Se desocupa"],
  ready: ["info", "Disponible"],
  repair: ["calm", "En adecuación"],
};
export const UnitBadge = ({ status }: { status: UnitStatus }) => <StatusBadge of={UNIT} status={status} />;
