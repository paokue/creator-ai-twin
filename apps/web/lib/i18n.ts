import { getDictionary, isLocale, type Locale } from "@twinme/shared";
import { notFound } from "next/navigation";
import { lang as rootLang } from "next/root-params";

export const LOCALE_COOKIE = "NEXT_LOCALE";

/** Server Components: current locale (from the /[lang] segment) and its dictionary. */
export async function getI18n() {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  return { lang: lang as Locale, t: getDictionary(lang) };
}

/** Prefix an app path with the locale: lp("ko", "/login") -> "/ko/login". */
export function lp(lang: string, path = "/") {
  return path === "/" ? `/${lang}` : `/${lang}${path}`;
}
