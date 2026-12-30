import { and, asc, eq } from "drizzle-orm";
import { meters, properties, readings, units } from "@/db/schema";
import { METERED } from "@/domain/allocation";
import { periodOf } from "@/domain/dates";
import { type Ctx, RuleError, inTransaction, logActivity } from "./context";
import { type ContractRow, listContracts } from "./contracts";

export type Unit = typeof units.$inferSelect;
export type Property = typeof properties.$inferSelect;
export type UnitStatus = "rented" | "leaving" | "ready" | "repair";

export interface UnitRow {
  unit: Unit;
  property: Property;
  contract: ContractRow | null;
  status: UnitStatus;
}

export function listUnits(ctx: Ctx, propertyId?: number): UnitRow[] {
  const live = new Map(
    listContracts(ctx.db, ctx.today, { propertyId })
      .filter((row) => !row.contract.moveOut)
      .map((row) => [row.unit.id, row]),
  );
  return ctx.db
    .select({ unit: units, property: properties })
    .from(units)
    .innerJoin(properties, eq(properties.id, units.propertyId))
    .where(propertyId === undefined ? undefined : eq(properties.id, propertyId))
    .orderBy(asc(properties.name), asc(units.id))
    .all()
    .map((row) => {
      const contract = live.get(row.unit.id) ?? null;
      const status: UnitStatus = contract ? (contract.status === "leaving" ? "leaving" : "rented") : row.unit.condition === "repair" ? "repair" : "ready";
      return { ...row, contract, status };
    });
}

export interface PropertyInput {
  name: string;
  address: string;
  neighborhood: string;
  commune: string;
  stratum: number;
  epmContract: string;
}

export function createProperty(ctx: Ctx, input: PropertyInput): number {
  if (ctx.db.select().from(properties).where(eq(properties.epmContract, input.epmContract)).get()) {
    throw new RuleError("Ese contrato EPM ya está en otro inmueble.");
  }
  const { id } = ctx.db.insert(properties).values(input).returning({ id: properties.id }).get();
  logActivity(ctx, "property", { text: "Inmueble creado: {name}", params: { name: input.name } }, `/inmuebles/${id}`);
  return id;
}

export interface UnitInput {
  propertyId: number;
  code: string;
  kind: Unit["kind"];
  bedrooms: number;
  areaM2: number;
  listRent: number;
  initial: Record<(typeof METERED)[number], number>;
}

/** A unit starts with its meters and what they show today. */
export function createUnit(ctx: Ctx, input: UnitInput): number {
  return inTransaction(ctx, (tx) => {
    const { initial, ...values } = input;
    if (tx.db.select().from(units).where(and(eq(units.propertyId, input.propertyId), eq(units.code, input.code))).get()) {
      throw new RuleError("Ya hay una unidad con ese nombre en el inmueble.");
    }
    const { id } = tx.db.insert(units).values(values).returning({ id: units.id }).get();
    for (const service of METERED) {
      if (input.kind === "commercial" && service === "gas") continue;
      const meter = tx.db.insert(meters).values({ unitId: id, service, serial: `${service[0]!.toUpperCase()}-N${String(id).padStart(4, "0")}` }).returning().get();
      const value = initial[service];
      tx.db.insert(readings).values({ meterId: meter.id, period: periodOf(tx.today), readOn: tx.today, kind: "initial", previousValue: value, value }).run();
    }
    logActivity(tx, "property", { text: "Unidad creada: {code}", params: { code: input.code } }, `/unidades/${id}`);
    return id;
  });
}
