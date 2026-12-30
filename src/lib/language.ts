import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { type I18n, type Text, i18n, isLang, preferredLang } from "./i18n";

export const LANG_COOKIE = "rentas_lang";

/** The language of this request: the one the visitor picked, or else the one their browser asks for. */
export const getI18n = cache(async (): Promise<I18n> => {
  const chosen = (await cookies()).get(LANG_COOKIE)?.value;
  return i18n(isLang(chosen) ? chosen : preferredLang((await headers()).get("accept-language")));
});

export const pageTitle = (text: Text) => async (): Promise<Metadata> => ({ title: (await getI18n()).t(text) });
