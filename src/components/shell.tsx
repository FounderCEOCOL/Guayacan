"use client";

import { Building2, FileText, Gauge, History, Info, LogOut, type LucideIcon, Menu, ReceiptText, RotateCcw, Users, X, Zap } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { changeRole, leavePreview, resetPreview } from "@/app/actions";
import type { Text } from "@/lib/i18n";
import { ROLES, ROLE_LABEL, type Role } from "@/lib/roles";
import { ActionForm, DialogButton } from "./form";
import { Logo } from "./logo";
import { cx } from "./ui";
import { useI18n } from "./language";

const NAV: { href: string; label: Text; icon: LucideIcon; also?: string }[] = [
  { href: "/panel", label: "Panel", icon: Gauge },
  { href: "/inmuebles", label: "Inmuebles", icon: Building2, also: "/unidades" },
  { href: "/contratos", label: "Contratos", icon: FileText },
  { href: "/servicios", label: "Servicios EPM", icon: Zap },
  { href: "/cobros", label: "Cobros", icon: ReceiptText },
  { href: "/inquilinos", label: "Inquilinos", icon: Users },
  { href: "/actividad", label: "Actividad", icon: History },
];

export function Sidebar({ role }: { role: Role }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // Remembering where it was opened closes the menu on its own after navigating.
  const isOpen = openOn === pathname;
  const itemClass = "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[0.9375rem] font-medium text-white/75 transition-colors hover:bg-night-2 hover:text-white";

  return (
    <div className="no-print bg-night text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col">
      <div className="flex items-center justify-between px-4 py-3 lg:px-5 lg:pt-6 lg:pb-5">
        <Link href="/panel" className="rounded-md focus-visible:outline-bloom">
          <Logo />
        </Link>
        <button
          type="button"
          className="-mr-2 rounded-lg p-2 hover:bg-night-2 lg:hidden"
          aria-expanded={isOpen}
          aria-controls="menu"
          aria-label={isOpen ? t("Cerrar menú") : t("Abrir menú")}
          onClick={() => setOpenOn(isOpen ? null : pathname)}
        >
          {isOpen ? <X /> : <Menu />}
        </button>
      </div>
      <div id="menu" className={cx("flex-1 flex-col overflow-y-auto px-3 pb-4 lg:flex", isOpen ? "flex" : "hidden")}>
        <nav aria-label={t("Principal")} className="space-y-0.5">
          {NAV.map(({ href, label, icon: Icon, also }) => {
            const isActive = pathname.startsWith(href) || (also !== undefined && pathname.startsWith(also));
            return (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cx(itemClass, "focus-visible:outline-bloom", isActive && "bg-night-2 text-white")}
              >
                <Icon size={18} className={isActive ? "text-bloom" : ""} aria-hidden />
                {t(label)}
              </Link>
            );
          })}
        </nav>
        <div className="mt-6 border-t border-white/15 pt-4 lg:mt-auto">
          <label htmlFor="role" className="block px-3 text-sm text-white/70">
            {t("Ver como")}
          </label>
          <select
            id="role"
            value={role}
            disabled={isPending}
            onChange={(event) => startTransition(() => changeRole(event.target.value))}
            className="mx-3 mt-1 mb-3 w-[calc(100%-1.5rem)] rounded-lg border border-white/25 bg-night-2 px-2.5 py-2 text-[0.9375rem] text-white focus-visible:outline-bloom"
          >
            {ROLES.map((value) => (
              <option key={value} value={value}>
                {t(ROLE_LABEL[value])}
              </option>
            ))}
          </select>
          <Link href="/acerca" className={itemClass}>
            <Info size={18} aria-hidden /> {t("Cómo está hecho")}
          </Link>
          <DialogButton
            title={t("¿Reiniciar la demo?")}
            className={itemClass}
            label={
              <>
                <RotateCcw size={18} aria-hidden /> {t("Reiniciar datos")}
              </>
            }
          >
            <ActionForm action={resetPreview} submit={t("Reiniciar")}>
              <p className="text-ink-2">{t("Se borran tus cambios y vuelven los datos de ejemplo.")}</p>
            </ActionForm>
          </DialogButton>
          <form action={leavePreview}>
            <button type="submit" className={itemClass}>
              <LogOut size={18} aria-hidden /> {t("Salir")}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
