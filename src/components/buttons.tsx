"use client";

import { Copy, Printer } from "lucide-react";
import { toast } from "./form";
import { buttonClass } from "./ui";
import { useI18n } from "./language";

export function PrintButton() {
  const { t } = useI18n();
  return (
    <button type="button" className={buttonClass("secondary")} onClick={() => window.print()}>
      <Printer size={16} aria-hidden /> {t("Imprimir")}
    </button>
  );
}

export function CopyButton({ text, label, done }: { text: string; label: string; done: string }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={buttonClass("secondary")}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast(done);
        } catch {
          toast(t("El navegador no dejó copiar. Copia el texto a mano."));
        }
      }}
    >
      <Copy size={16} aria-hidden /> {label}
    </button>
  );
}
