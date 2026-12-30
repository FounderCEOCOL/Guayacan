import type { Text } from "./i18n";

/** Shared by server and client. The server is the one that enforces it. */
export const ROLES = ["admin", "collector", "viewer"] as const;
export type Role = (typeof ROLES)[number];
export type Permission = "contracts" | "properties" | "utilities" | "payments" | "voidPayments";

export const ROLE_LABEL: Record<Role, Text> = {
  admin: "Administrador",
  collector: "Auxiliar de cartera",
  viewer: "Solo lectura",
};

/** Who did something: the visitor in one of the roles, or the app on its own. */
export type Actor = Role | "system";
export const ACTOR_LABEL: Record<Actor, Text> = { ...ROLE_LABEL, system: "Sistema" };

const GRANTS: Record<Role, readonly Permission[]> = {
  admin: ["contracts", "properties", "utilities", "payments", "voidPayments"],
  collector: ["utilities", "payments"],
  viewer: [],
};

export const isRole = (value: string): value is Role => (ROLES as readonly string[]).includes(value);
export const can = (role: Role, permission: Permission): boolean => GRANTS[role].includes(permission);
