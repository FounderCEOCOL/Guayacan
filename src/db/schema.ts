import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { Message } from "@/lib/i18n";
import type { Actor } from "@/lib/roles";

/**
 * Money is whole Colombian pesos. Dates are "YYYY-MM-DD" and periods "YYYY-MM"
 * text. The tables themselves are created by `ddl.ts`; a test keeps both equal.
 */
const id = () => integer("id").primaryKey({ autoIncrement: true });

export const properties = sqliteTable("properties", {
  id: id(),
  name: text("name").notNull(),
  address: text("address").notNull(),
  neighborhood: text("neighborhood").notNull(),
  commune: text("commune").notNull(),
  stratum: integer("stratum").notNull(),
  epmContract: text("epm_contract").notNull().unique(),
});

export const units = sqliteTable(
  "units",
  {
    id: id(),
    propertyId: integer("property_id").notNull().references(() => properties.id),
    code: text("code").notNull(),
    kind: text("kind", { enum: ["apartment", "studio", "commercial"] }).notNull(),
    bedrooms: integer("bedrooms").notNull(),
    areaM2: integer("area_m2").notNull(),
    listRent: integer("list_rent").notNull(),
    /** A unit under repair cannot be rented until someone marks it ready. */
    condition: text("condition", { enum: ["ready", "repair"] }).notNull().default("ready"),
  },
  (t) => [uniqueIndex("units_property_code").on(t.propertyId, t.code)],
);

export const meters = sqliteTable(
  "meters",
  {
    id: id(),
    unitId: integer("unit_id").notNull().references(() => units.id),
    service: text("service", { enum: ["energy", "water", "gas"] }).notNull(),
    serial: text("serial").notNull(),
  },
  (t) => [uniqueIndex("meters_unit_service").on(t.unitId, t.service)],
);

export const tenants = sqliteTable("tenants", {
  id: id(),
  fullName: text("full_name").notNull(),
  documentNumber: text("document_number").notNull().unique(),
  phone: text("phone").notNull(),
  email: text("email").notNull(),
  occupation: text("occupation").notNull().default(""),
});

export const contracts = sqliteTable(
  "contracts",
  {
    id: id(),
    number: text("number").notNull().unique(),
    unitId: integer("unit_id").notNull().references(() => units.id),
    tenantId: integer("tenant_id").notNull().references(() => tenants.id),
    kind: text("kind", { enum: ["housing", "commercial"] }).notNull(),
    moveIn: text("move_in").notNull(),
    /** Last day in the unit. Null while the tenant lives there. */
    moveOut: text("move_out"),
    /** Agreed departure, announced in advance. The contract stays active until the exit is recorded. */
    plannedMoveOut: text("planned_move_out"),
    noticeDate: text("notice_date"),
    exitReason: text("exit_reason"),
    dueDay: integer("due_day").notNull(),
    occupants: integer("occupants").notNull(),
    guarantee: text("guarantee", { enum: ["cosigner", "insurance", "deposit"] }).notNull(),
    guaranteeDetail: text("guarantee_detail").notNull(),
    depositAmount: integer("deposit_amount").notNull().default(0),
  },
  (t) => [index("contracts_unit").on(t.unitId), index("contracts_tenant").on(t.tenantId)],
);

/** One row per agreed year. A renewal adds a term; the contract stays the same. */
export const contractTerms = sqliteTable(
  "contract_terms",
  {
    id: id(),
    contractId: integer("contract_id").notNull().references(() => contracts.id),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    monthlyRent: integer("monthly_rent").notNull(),
    increasePct: real("increase_pct").notNull().default(0),
  },
  (t) => [uniqueIndex("terms_contract_start").on(t.contractId, t.startDate)],
);

/** Bills as they arrive by email, before anyone reads them. */
export const epmMailbox = sqliteTable("epm_mailbox", {
  id: id(),
  receivedOn: text("received_on").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: text("status", { enum: ["pending", "imported", "rejected"] }).notNull().default("pending"),
  detail: text("detail", { mode: "json" }).$type<Message>(),
});

export const epmBills = sqliteTable(
  "epm_bills",
  {
    id: id(),
    propertyId: integer("property_id").notNull().references(() => properties.id),
    /** Month of consumption. It is charged to the tenants the month after. */
    period: text("period").notNull(),
    documentNumber: text("document_number").notNull().unique(),
    issuedOn: text("issued_on").notNull(),
    dueOn: text("due_on").notNull(),
    paidOn: text("paid_on"),
    energyKwh: real("energy_kwh").notNull(),
    energyCost: integer("energy_cost").notNull(),
    waterM3: real("water_m3").notNull(),
    waterCost: integer("water_cost").notNull(),
    sewerCost: integer("sewer_cost").notNull(),
    gasM3: real("gas_m3").notNull(),
    gasCost: integer("gas_cost").notNull(),
    fixedCharges: integer("fixed_charges").notNull(),
    cleaningCost: integer("cleaning_cost").notNull(),
    lightingCost: integer("lighting_cost").notNull(),
    total: integer("total").notNull(),
    rawText: text("raw_text").notNull(),
  },
  (t) => [uniqueIndex("bills_property_period").on(t.propertyId, t.period)],
);

export const readings = sqliteTable(
  "readings",
  {
    id: id(),
    meterId: integer("meter_id").notNull().references(() => meters.id),
    period: text("period").notNull(),
    readOn: text("read_on").notNull(),
    kind: text("kind", { enum: ["initial", "monthly", "entry", "exit"] }).notNull(),
    previousValue: real("previous_value").notNull(),
    value: real("value").notNull(),
    /** Who consumed between the previous reading and this one. Null: the owner. */
    contractId: integer("contract_id").references(() => contracts.id),
  },
  (t) => [
    uniqueIndex("readings_meter_date_kind").on(t.meterId, t.readOn, t.kind),
    index("readings_period").on(t.period),
    index("readings_contract").on(t.contractId),
  ],
);

export const charges = sqliteTable(
  "charges",
  {
    id: id(),
    contractId: integer("contract_id").notNull().references(() => contracts.id),
    /** Rent of this month plus the utilities consumed the month before. */
    period: text("period").notNull(),
    dueOn: text("due_on").notNull(),
    services: text("services", { enum: ["pending", "included", "none"] }).notNull(),
    /** The settlement made on the way out. Later bills never change it. */
    isFinal: integer("is_final", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [uniqueIndex("charges_contract_period").on(t.contractId, t.period), index("charges_period").on(t.period)],
);

export const CONCEPTS = [
  "rent", "energy", "water", "sewer", "gas", "fixed", "cleaning", "lighting", "deposit",
] as const;
export type Concept = (typeof CONCEPTS)[number];

export const chargeItems = sqliteTable(
  "charge_items",
  {
    id: id(),
    chargeId: integer("charge_id").notNull().references(() => charges.id),
    concept: text("concept", { enum: CONCEPTS }).notNull(),
    /** Month the item belongs to: the charge's own for rent, the one before for utilities. */
    period: text("period").notNull(),
    /** How the amount came out. Kept as data, so either language can show it. */
    detail: text("detail", { mode: "json" }).$type<Message>().notNull(),
    quantity: real("quantity").notNull().default(0),
    unitRate: real("unit_rate").notNull().default(0),
    amount: integer("amount").notNull(),
  },
  (t) => [index("items_charge").on(t.chargeId)],
);

export const PAYMENT_METHODS = ["transfer", "nequi", "pse", "cash"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const payments = sqliteTable(
  "payments",
  {
    id: id(),
    chargeId: integer("charge_id").notNull().references(() => charges.id),
    paidOn: text("paid_on").notNull(),
    amount: integer("amount").notNull(),
    method: text("method", { enum: PAYMENT_METHODS }).notNull(),
    reference: text("reference").notNull().default(""),
    /** A wrong payment is voided, never deleted. */
    voidedOn: text("voided_on"),
  },
  (t) => [index("payments_charge").on(t.chargeId), index("payments_date").on(t.paidOn)],
);

export const activity = sqliteTable("activity", {
  id: id(),
  happenedAt: text("happened_at").notNull(),
  actor: text("actor").$type<Actor>().notNull(),
  kind: text("kind", { enum: ["contract", "payment", "utilities", "property", "tenant"] }).notNull(),
  summary: text("summary", { mode: "json" }).$type<Message>().notNull(),
  link: text("link").notNull().default(""),
});
