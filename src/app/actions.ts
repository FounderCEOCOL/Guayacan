"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSandbox, deleteSandbox } from "@/db/sandbox";
import { PAYMENT_METHODS } from "@/db/schema";
import { isIsoDate, isPeriod } from "@/domain/dates";
import { registerPayment, voidPayment } from "@/features/billing";
import { type Ctx, RuleError, dryRun, inTransaction } from "@/features/context";
import {
  type ReadingValues, type Settlement, cancelNotice, createContract, createTenant, markUnitReady, registerExit, registerNotice, renewContract, updateTenant,
} from "@/features/contracts";
import { createProperty, createUnit } from "@/features/properties";
import { type SyncResult, markBillPaid, saveReadings, syncEpm } from "@/features/utilities";
import { allow } from "@/lib/rate-limit";
import { type Permission, can, isRole } from "@/lib/roles";
import { SESSION_COOKIE, getSession, requireSession, saveSession } from "@/lib/session";

export interface FormState {
  ok: boolean;
  message: string;
  fields?: Record<string, string>;
}

// ── Demo session ─────────────────────────────────────────────────────────────

export async function startPreview(): Promise<FormState> {
  const head = await headers();
  const ip = head.get("cf-connecting-ip") ?? head.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!allow(`preview:${ip}`, 12)) {
    return { ok: false, message: "Abriste la vista previa muchas veces seguidas. Espera unos minutos e intenta de nuevo." };
  }
  await saveSession(createSandbox(), "admin");
  redirect("/panel");
}

export async function leavePreview(): Promise<void> {
  const session = await getSession();
  if (session) deleteSandbox(session.sandboxId);
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function resetPreview(): Promise<FormState> {
  const session = await requireSession();
  if (!allow(`reset:${session.sandboxId}`, 12)) return { ok: false, message: "Espera unos minutos para reiniciar otra vez." };
  deleteSandbox(session.sandboxId);
  await saveSession(createSandbox(), session.role);
  redirect("/panel");
}

export async function changeRole(role: string): Promise<void> {
  const session = await requireSession();
  if (isRole(role)) await saveSession(session.sandboxId, role);
  revalidatePath("/", "layout");
}

// ── Plumbing ─────────────────────────────────────────────────────────────────

class InputError extends Error {
  constructor(readonly fields: Record<string, string>) {
    super("Revisa los campos marcados.");
  }
}

function parse<T extends z.ZodType>(schema: T, form: FormData): z.output<T> {
  const result = schema.safeParse(Object.fromEntries(form));
  if (result.success) return result.data;
  throw new InputError(Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]).reverse()));
}

/** Every change goes through here: session, permission, rules and one clear message. */
async function run<T>(permission: Permission, work: (ctx: Ctx) => T): Promise<{ state: FormState; value?: T }> {
  const { ctx, role } = await requireSession();
  if (!can(role, permission)) return { state: { ok: false, message: "Tu perfil no permite este cambio. Cambia de perfil en el menú." } };
  try {
    return { state: { ok: true, message: "" }, value: work(ctx) };
  } catch (error) {
    if (error instanceof InputError) return { state: { ok: false, message: error.message, fields: error.fields } };
    if (error instanceof RuleError) return { state: { ok: false, message: error.message } };
    if ((error as { code?: string }).code === "SQLITE_FULL") {
      return { state: { ok: false, message: "Tu copia de la demo llegó a su límite de tamaño. Reiníciala desde el menú." } };
    }
    throw error;
  }
}

async function change(permission: Permission, message: string, work: (ctx: Ctx) => unknown): Promise<FormState> {
  const { state } = await run(permission, work);
  if (state.ok) revalidatePath("/", "layout");
  return state.ok ? { ok: true, message } : state;
}

const id = z.coerce.number().int().positive();
const text = (max: number, message: string) => z.string().trim().min(1, message).max(max, `Máximo ${max} caracteres.`);
const optionalText = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres.`).default("");
const date = z.string().refine(isIsoDate, "Elige una fecha.");
/** Accepts what people type: "$ 1.450.000" or "1450000". */
const pesos = z
  .string()
  .transform((value) => Number(value.replace(/[^\d]/g, "")))
  .pipe(z.number().int().positive("Escribe un valor mayor que cero.").max(500_000_000, "Ese valor es demasiado alto."));
const months = z.coerce.number().int().min(1).max(60);
const reading = z.coerce.number().min(0, "La lectura no puede ser negativa.").max(9_999_999, "Esa lectura es demasiado alta.");

/** Meter readings travel as reading-<meterId>. Empty ones are left out and the rules ask for them by name. */
function readingsFrom(form: FormData): ReadingValues {
  const values: ReadingValues = {};
  const errors: Record<string, string> = {};
  for (const [name, value] of form) {
    const match = name.match(/^reading-(\d+)$/);
    if (!match || value === "") continue;
    const parsed = reading.safeParse(value);
    if (parsed.success) values[Number(match[1])] = parsed.data;
    else errors[name] = parsed.error.issues[0]!.message;
  }
  if (Object.keys(errors).length > 0) throw new InputError(errors);
  return values;
}

// ── Payments ─────────────────────────────────────────────────────────────────

const paymentSchema = z.object({ chargeId: id, paidOn: date, amount: pesos, method: z.enum(PAYMENT_METHODS), reference: optionalText(40) });

export async function payAction(_: FormState | null, form: FormData): Promise<FormState> {
  return change("payments", "Pago registrado", (ctx) => registerPayment(ctx, parse(paymentSchema, form)));
}

export async function voidPaymentAction(_: FormState | null, form: FormData): Promise<FormState> {
  return change("voidPayments", "Pago anulado", (ctx) => voidPayment(ctx, id.parse(form.get("id"))));
}

// ── Utilities ────────────────────────────────────────────────────────────────

export async function syncAction(): Promise<{ state: FormState; results: SyncResult[] }> {
  const { state, value } = await run("utilities", syncEpm);
  if (state.ok) revalidatePath("/", "layout");
  return { state, results: value ?? [] };
}

export async function payBillAction(_: FormState | null, form: FormData): Promise<FormState> {
  return change("utilities", "Factura marcada como pagada", (ctx) => markBillPaid(ctx, id.parse(form.get("id"))));
}

const sheetSchema = z.object({ propertyId: id, period: z.string().refine(isPeriod) });

export async function saveReadingsAction(_: FormState | null, form: FormData): Promise<FormState> {
  let charged = 0;
  const state = await change("utilities", "", (ctx) => {
    const { propertyId, period } = parse(sheetSchema, form);
    charged = saveReadings(ctx, propertyId, period, readingsFrom(form));
  });
  if (!state.ok) return state;
  return { ok: true, message: charged > 0 ? `Lecturas guardadas y servicios repartidos en ${charged} cobros` : "Lecturas guardadas. Falta la factura de EPM para repartir" };
}

// ── Contracts ────────────────────────────────────────────────────────────────

const tenantSchema = z.object({
  fullName: text(80, "Escribe el nombre completo."),
  documentNumber: z.string().trim().regex(/^[\d.]{6,14}$/, "Escribe solo números.").transform((value) => value.replace(/\./g, "")),
  phone: text(20, "Escribe un teléfono."),
  email: z.email("Escribe un correo válido."),
  occupation: optionalText(60),
});

const contractSchema = z.object({
  unitId: z.coerce.number().int().positive("Elige una unidad."),
  tenantId: z.string(),
  moveIn: date,
  months,
  monthlyRent: pesos,
  dueDay: z.coerce.number().int().min(1).max(30),
  occupants: z.coerce.number().int().min(1, "Mínimo una persona.").max(12, "Máximo 12 personas."),
  guarantee: z.enum(["cosigner", "insurance", "deposit"]),
  guaranteeDetail: text(80, "Completa la garantía."),
  depositAmount: z.string().default("").transform((value) => Number(value.replace(/[^\d]/g, ""))),
});

export async function createContractAction(_: FormState | null, form: FormData): Promise<FormState> {
  const { state, value } = await run("contracts", (ctx) =>
    inTransaction(ctx, (tx) => {
      const input = parse(contractSchema, form);
      const tenantId = input.tenantId === "new" ? createTenant(tx, parse(tenantSchema, form)) : Number(input.tenantId);
      if (!tenantId) throw new InputError({ tenantId: "Elige un inquilino." });
      return createContract(tx, { ...input, tenantId, entryReadings: readingsFrom(form) });
    }),
  );
  if (!state.ok) return state;
  revalidatePath("/", "layout");
  redirect(`/contratos/${value}?nuevo=1`);
}

const renewSchema = z.object({ id, months, monthlyRent: pesos });

export async function renewAction(_: FormState | null, form: FormData): Promise<FormState> {
  return change("contracts", "Contrato renovado", (ctx) => {
    const input = parse(renewSchema, form);
    renewContract(ctx, input.id, input);
  });
}

const noticeSchema = z.object({ id, plannedMoveOut: date, reason: text(120, "Escribe el motivo.") });

export async function noticeAction(_: FormState | null, form: FormData): Promise<FormState> {
  return change("contracts", "Preaviso registrado", (ctx) => {
    const input = parse(noticeSchema, form);
    registerNotice(ctx, input.id, input);
  });
}

export async function cancelNoticeAction(_: FormState | null, form: FormData): Promise<FormState> {
  return change("contracts", "Preaviso cancelado", (ctx) => cancelNotice(ctx, id.parse(form.get("id"))));
}

const exitSchema = z.object({ id, moveOut: date, reason: text(120, "Escribe el motivo.") });
const exitFrom = (form: FormData) => ({ ...parse(exitSchema, form), readings: readingsFrom(form) });

export async function quoteExitAction(form: FormData): Promise<{ state: FormState; settlement?: Settlement }> {
  const { state, value } = await run("contracts", (ctx) => {
    const input = exitFrom(form);
    return dryRun(ctx, (tx) => registerExit(tx, input.id, input));
  });
  return { state, settlement: value };
}

export async function confirmExitAction(form: FormData): Promise<FormState> {
  const { state, value } = await run("contracts", (ctx) => {
    const input = exitFrom(form);
    return registerExit(ctx, input.id, input);
  });
  if (!state.ok) return state;
  revalidatePath("/", "layout");
  redirect(`/cobros/${value!.chargeId}?salida=1`);
}

// ── Tenants, units and properties ────────────────────────────────────────────

export async function updateTenantAction(_: FormState | null, form: FormData): Promise<FormState> {
  return change("contracts", "Datos guardados", (ctx) =>
    updateTenant(ctx, id.parse(form.get("id")), parse(tenantSchema.pick({ phone: true, email: true, occupation: true }), form)),
  );
}

export async function unitReadyAction(_: FormState | null, form: FormData): Promise<FormState> {
  return change("properties", "Unidad lista para arrendar", (ctx) => markUnitReady(ctx, id.parse(form.get("id"))));
}

const propertySchema = z.object({
  name: text(60, "Escribe el nombre."),
  address: text(80, "Escribe la dirección."),
  neighborhood: text(40, "Escribe el barrio."),
  commune: text(30, "Elige la comuna."),
  stratum: z.coerce.number().int().min(1).max(6),
  epmContract: z.string().trim().regex(/^\d{5,10}$/, "Son entre 5 y 10 números."),
});

export async function createPropertyAction(_: FormState | null, form: FormData): Promise<FormState> {
  return change("properties", "Inmueble creado", (ctx) => createProperty(ctx, parse(propertySchema, form)));
}

const unitSchema = z.object({
  propertyId: id,
  code: text(20, "Escribe el nombre o número."),
  kind: z.enum(["apartment", "studio", "commercial"]),
  bedrooms: z.coerce.number().int().min(0).max(10),
  areaM2: z.coerce.number().int().min(8, "Mínimo 8 m².").max(2000, "Máximo 2.000 m²."),
  listRent: pesos,
  energy: reading,
  water: reading,
  gas: reading.default(0),
});

export async function createUnitAction(_: FormState | null, form: FormData): Promise<FormState> {
  return change("properties", "Unidad creada", (ctx) => {
    const { energy, water, gas, ...unit } = parse(unitSchema, form);
    createUnit(ctx, { ...unit, initial: { energy, water, gas } });
  });
}
