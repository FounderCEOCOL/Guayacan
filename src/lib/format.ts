import type { Concept, PaymentMethod } from "@/db/schema";
import type { Service } from "@/domain/allocation";
import type { ServiceKey } from "@/domain/epm-bill";
import type { Text } from "./i18n";

/** Identity numbers are shown by their last four digits everywhere but the contract itself. */
export const maskDocument = (document: string): string => `CC ···${document.replace(/\D/g, "").slice(-4)}`;

export const UNIT_KIND = { apartment: "Apartamento", studio: "Apartaestudio", commercial: "Local comercial" } as const satisfies Record<string, Text>;
export const LEASE_KIND = { housing: "Vivienda", commercial: "Comercial" } as const satisfies Record<string, Text>;
export const GUARANTEE = { cosigner: "Codeudor", insurance: "Póliza de arrendamiento", deposit: "Depósito" } as const satisfies Record<string, Text>;
export const SERVICE: Record<Service, Text> = { energy: "Energía", water: "Agua", gas: "Gas" };
export const SERVICE_UNIT: Record<Service, string> = { energy: "kWh", water: "m³", gas: "m³" };
export const BILL_SECTION: Record<ServiceKey, Text> = {
  energy: "Energía",
  water: "Acueducto",
  sewer: "Alcantarillado",
  gas: "Gas natural",
};
export const CONCEPT: Record<Concept, Text> = {
  rent: "Arriendo",
  energy: "Energía",
  water: "Acueducto",
  sewer: "Alcantarillado",
  gas: "Gas natural",
  fixed: "Cargos fijos",
  cleaning: "Aseo",
  lighting: "Alumbrado público",
  deposit: "Devolución del depósito",
};
export const PAYMENT_METHOD: Record<PaymentMethod, Text> = {
  transfer: "Transferencia",
  nequi: "Nequi",
  pse: "PSE",
  cash: "Efectivo",
};
