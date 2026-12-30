/** Shared by server and client. The server is the one that enforces it. */
export const ROLES = ["admin", "collector", "viewer"] as const;
export type Role = (typeof ROLES)[number];
export type Permission = "contracts" | "properties" | "utilities" | "payments" | "voidPayments";

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administrador",
  collector: "Auxiliar de cartera",
  viewer: "Solo lectura",
};

const GRANTS: Record<Role, readonly Permission[]> = {
  admin: ["contracts", "properties", "utilities", "payments", "voidPayments"],
  collector: ["utilities", "payments"],
  viewer: [],
};

export const isRole = (value: string): value is Role => (ROLES as readonly string[]).includes(value);
export const can = (role: Role, permission: Permission): boolean => GRANTS[role].includes(permission);
