"use client";

import { type ReactNode, createContext, useContext, useEffect, useRef, useState, useTransition } from "react";
import { changeLanguage } from "@/app/actions";
import { type I18n, LANGS, type Lang, i18n } from "@/lib/i18n";
import { cx } from "./ui";

const LanguageContext = createContext<Lang>("es");

export const LanguageProvider = ({ lang, children }: { lang: Lang; children: ReactNode }) => <LanguageContext value={lang}>{children}</LanguageContext>;

export const useI18n = (): I18n => i18n(useContext(LanguageContext));

/** Each language named in itself: whoever looks for theirs can read it. */
const NAMES: Record<Lang, string> = { es: "Español", en: "English" };
const BUBBLE = "flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-sm font-semibold transition-colors focus-visible:outline-bloom max-lg:size-11";

/** One bubble with the current language. Opening it slides the other one out beside it. */
export function LanguageButton({ className }: { className?: string }) {
  const { lang, t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onPointer = (event: PointerEvent) => root.current?.contains(event.target as Node) || setIsOpen(false);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setIsOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  return (
    <div ref={root} role="group" aria-label={t("Idioma")} className={cx("no-print flex items-center rounded-full bg-night/45 p-0.5 text-white backdrop-blur-md", className)}>
      <div className={cx("flex overflow-hidden transition-[max-width,opacity] duration-300 motion-reduce:transition-none", isOpen ? "max-w-14 opacity-100" : "max-w-0 opacity-0")}>
        {LANGS.filter((other) => other !== lang).map((other) => (
          <button
            key={other}
            type="button"
            lang={other}
            title={NAMES[other]}
            aria-label={NAMES[other]}
            aria-hidden={!isOpen}
            tabIndex={isOpen ? 0 : -1}
            disabled={isPending}
            className={cx(BUBBLE, "mr-0.5 hover:bg-white/20")}
            onClick={() =>
              startTransition(async () => {
                await changeLanguage(other);
                setIsOpen(false);
              })
            }
          >
            {other.toUpperCase()}
          </button>
        ))}
      </div>
      <button type="button" title={t("Idioma")} aria-label={`${t("Idioma")}: ${NAMES[lang]}`} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className={cx(BUBBLE, "bg-white text-ink", isPending && "opacity-60")}>
        {lang.toUpperCase()}
      </button>
    </div>
  );
}
