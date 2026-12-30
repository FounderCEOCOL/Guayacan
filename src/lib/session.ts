import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { openSandbox } from "@/db/sandbox";
import { todayInBogota } from "@/domain/dates";
import type { Ctx } from "@/features/context";
import { type Role, isRole } from "./roles";

export const SESSION_COOKIE = "rentas_demo";

export interface Session {
  ctx: Ctx;
  role: Role;
  sandboxId: string;
}

/**
 * There are no accounts: the cookie names the visitor's own sandbox and the
 * role they chose to look through. Changing it by hand only opens another
 * random database, and 128 random bits cannot be guessed.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const [sandboxId = "", role = ""] = ((await cookies()).get(SESSION_COOKIE)?.value ?? "").split(".");
  const db = openSandbox(sandboxId);
  if (!db || !isRole(role)) return null;
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit" }).format(new Date());
  return { ctx: { db, today: todayInBogota(), time, actor: role }, role, sandboxId };
});

export async function requireSession(): Promise<Session> {
  return (await getSession()) ?? redirect("/login?sesion=vencida");
}

export const isHttps = async (): Promise<boolean> => (await headers()).get("x-forwarded-proto") === "https";

export async function saveSession(sandboxId: string, role: Role): Promise<void> {
    (await cookies()).set(SESSION_COOKIE, `${sandboxId}.${role}`, { httpOnly: true, sameSite: "lax", secure: await isHttps(), path: "/", maxAge: 60 * 60 * 12 });
}
