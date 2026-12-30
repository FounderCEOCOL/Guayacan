"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSandbox, deleteSandbox } from "@/db/sandbox";
import { PAYMENT_METHODS } from "@/db/schema";
import { isIsoDate, isPeriod } from "@/domain/dates";
import { registerPayment, voidPayment } from "@/features/billing";
import { type Ctx, dryRun, inTransaction } from "@/features/context";
import {
  type ReadingValues, type Settlement, cancelNotice, createContract, createTenant, markUnitReady, registerExit, registerNotice, renewContract, updateTenant,
} from "@/features/contracts";
import { createProperty, createUnit } from "@/features/properties";
import { type SyncResult, markBillPaid, saveReadings, syncEpm } from "@/features/utilities";
import { allow, visitorAddress } from "@/lib/rate-limit";
import { type I18n, type Message, SpokenError, type Text, isLang, isText } from "@/lib/i18n";
import { LANG_COOKIE, getI18n } from "@/lib/language";
import { type Permission, can, isRole } from "@/lib/roles";
import { SESSION_COOKIE, getSession, isHttps, requireSession, saveSession } from "@/lib/session";

export interface FormState {
  ok: boolean;
  message: string;
  fields?: Record<string, string>;
}

// ── Demo session ─────────────────────────────────────────────────────────────

/** Opening and resetting both copy a database, so they share one count per address. */
async function canCopy(): Promise<boolean> {
  if (allow(`copy:${visitorAddress(await headers())}`, 12)) return true;
  console.warn(JSON.stringify({ event: "copy-limit", at: new Date().toISOString() }));
  return false;
}

export async function startPreview(): Promise<FormState> {
  if (!(await canCopy())) {
    const { t } = await getI18n();
    return { ok: false, message: t("Abriste la vista previa muchas veces seguidas. Espera unos minutos e intenta de nuevo.") };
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
  if (!(await canCopy())) {
    const { t } = await getI18n();
    return { ok: false, message: t("Espera unos minutos para reiniciar otra vez.") };
  }
  deleteSandbox(session.sandboxId);
  await saveSession(createSandbox(), session.role);
  redirect("/panel");
}

export async function changeRole(role: string): Promise<void> {
  const session = await requireSession();
  if (isRole(role)) await saveSession(session.sandboxId, role);
  revalidatePath("/", "layout");
}

export async function changeLanguage(lang: string): Promise<void> {
  if (!isLang(lang)) return;
  (await cookies()).set(LANG_COOKIE, lang, { httpOnly: true, sameSite: "lax", secure: await isHttps(), path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
}

// ── Plumbing ─────────────────────────────────────────────────────────────────

class InputError extends Error {
  constructor(readonly fields: Record<string, Message>) {
    super("Invalid input");
  }
}

/** Zod carries our own texts. Its built-in ones only show up on requests made by hand. */
const messageOf = (issue: z.core.$ZodIssue): Message =>
  isText(issue.message) ? { text: issue.message, params: issue.code === "too_big" ? { max: Number(issue.maximum) } : {} } : { text: "Este dato no es válido." };

function parse<T extends z.ZodType>(schema: T, form: FormData): z.output<T> {
  const result = schema.safeParse(Object.fromEntries(form));
  if (result.success) return result.data;
  throw new InputError(Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), messageOf(issue)]).reverse()));
}

/** Every change goes through here: session, permission, rules and one clear message. */
async function run<T>(permission: Permission, work: (ctx: Ctx) => T): Promise<{ state: FormState; value?: T }> {
  const { ctx, role } = await requireSession();
  const i18n = await getI18n();
  if (!can(role, permission)) {
    // The screens hide what a role cannot do, so this request was made by hand.
    console.warn(JSON.stringify({ event: "forbidden", role, permission, at: new Date().toISOString() }));
    return { state: { ok: false, message: i18n.t("Tu perfil no permite este cambio. Cambia de perfil en el menú.") } };
  }
  try {
    return { state: { ok: true, message: "" }, value: work(ctx) };
  } catch (error) {
        const refusal = refusalFor(error, i18n);
    if (!refusal) throw error;
    return { state: refusal };
  }
}

/** The answer to an error we expect, or null for a bug. */
function refusalFor(error: unknown, { t, say }: I18n): FormState | null {
  if (error instanceof InputError) {
    return { ok: false, message: t("Revisa los campos marcados."), fields: Object.fromEntries(Object.entries(error.fields).map(([name, message]) => [name, say(message)])) };
  }
  if (error instanceof SpokenError) return { ok: false, message: say(error.said) };
  if (error instanceof z.ZodError) return { ok: false, message: t("Este dato no es válido.") };
  if ((error as { code?: string }).code === "SQLITE_FULL") return { ok: false, message: t("Tu copia de la demo llegó a su límite de tamaño. Reiníciala desde el menú.") };
  return null;
}

async function change(permission: Permission, done: Text, work: (ctx: Ctx) => unknown): Promise<FormState> {
  const { state } = await run(permission, work);
  if (state.ok) revalidatePath("/", "layout");
  return state.ok ? { ok: true, message: (await getI18n()).t(done) } : state;
}

const id = z.coerce.number().int().positive();
const say = (text: Text) => text;
const text = (max: number, message: Text) => z.string().trim().min(1, message).max(max, say("Máximo {max} caracteres."));
const optionalText = (max: number) => z.string().trim().max(max, say("Máximo {max} caracteres.")).default("");
const date = z.string().refine(isIsoDate, say("Elige una fecha."));
/** Accepts what people type: "$ 1.450.000" or "1450000". */
const pesos = z
  .string()
  .transform((value) => Number(value.replace(/[^\d]/g, "")))
  .pipe(z.number().int().positive(say("Escribe un valor mayor que cero.")).max(500_000_000, say("Ese valor es demasiado alto.")));
const months = z.coerce.number().int().min(1).max(60);
const reading = z.coerce.number().min(0, say("La lectura no puede ser negativa.")).max(9_999_999, say("Esa lectura es demasiado alta."));

/** Meter readings travel as reading-<meterId>. Empty ones are left out and the rules ask for them by name. */
function readingsFrom(form: FormData): ReadingValues {
  const values: ReadingValues = {};
  const errors: Record<string, Message> = {};
  for (const [name, value] of form) {
    const match = name.match(/^reading-(\d+)$/);
    if (!match || value === "") continue;
    const parsed = reading.safeParse(value);
    if (parsed.success) values[Number(match[1])] = parsed.data;
    else errors[name] = messageOf(parsed.error.issues[0]!);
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
    const state = await change("utilities", "Lecturas guardadas. Falta la factura de EPM para repartir", (ctx) => {
    const { propertyId, period } = parse(sheetSchema, form);
    charged = saveReadings(ctx, propertyId, period, readingsFrom(form));
  });
  if (!state.ok || charged === 0) return state;
  return { ok: true, message: (await getI18n()).t("Lecturas guardadas y servicios repartidos en {charges}", { charges: { count: charged, noun: "charge" } }) };
}

// ── Contracts ────────────────────────────────────────────────────────────────

const tenantSchema = z.object({
  fullName: text(80, "Escribe el nombre completo."),
  documentNumber: z.string().trim().regex(/^[\d.]{6,14}$/, say("Escribe solo números.")).transform((value) => value.replace(/\./g, "")),
  phone: text(20, "Escribe un teléfono."),
  email: z.email(say("Escribe un correo válido.")),
  occupation: optionalText(60),
});

const contractSchema = z.object({
  unitId: z.coerce.number().int().positive(say("Elige una unidad.")),
  tenantId: z.string(),
  moveIn: date,
  months,
  monthlyRent: pesos,
  dueDay: z.coerce.number().int().min(1).max(30),
  occupants: z.coerce.number().int().min(1, say("Mínimo una persona.")).max(12, say("Máximo 12 personas.")),
  guarantee: z.enum(["cosigner", "insurance", "deposit"]),
  guaranteeDetail: text(80, "Completa la garantía."),
  depositAmount: z.string().default("").transform((value) => Number(value.replace(/[^\d]/g, ""))),
});

export async function createContractAction(_: FormState | null, form: FormData): Promise<FormState> {
  const { state, value } = await run("contracts", (ctx) =>
    inTransaction(ctx, (tx) => {
      const input = parse(contractSchema, form);
      const tenantId = input.tenantId === "new" ? createTenant(tx, parse(tenantSchema, form)) : Number(input.tenantId);
      if (!tenantId) throw new InputError({ tenantId: { text: "Elige un inquilino." } });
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
  epmContract: z.string().trim().regex(/^\d{5,10}$/, say("Son entre 5 y 10 números.")),
});

export async function createPropertyAction(_: FormState | null, form: FormData): Promise<FormState> {
  return change("properties", "Inmueble creado", (ctx) => createProperty(ctx, parse(propertySchema, form)));
}

const unitSchema = z.object({
  propertyId: id,
  code: text(20, "Escribe el nombre o número."),
  kind: z.enum(["apartment", "studio", "commercial"]),
  bedrooms: z.coerce.number().int().min(0).max(10),
  areaM2: z.coerce.number().int().min(8, say("Mínimo 8 m².")).max(2000, say("Máximo 2.000 m².")),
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
