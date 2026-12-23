import { SUPPORTED_LOCALES, type Locale } from "../constants";
import { en } from "./en";
import { ko } from "./ko";
import { vi } from "./vi";

export type Widen<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? readonly Widen<U>[]
    : { [K in keyof T]: Widen<T[K]> };

/** Shape of every locale's UI copy (derived from English). */
export type Dictionary = Widen<typeof en>;

export const dictionaries: Record<Locale, Dictionary> = { en, ko, vi };

export function getDictionary(locale: string): Dictionary {
  return dictionaries[isLocale(locale) ? locale : "en"];
}

export function isLocale(value: string | null | undefined): value is Locale {
  return (SUPPORTED_LOCALES as readonly unknown[]).includes(value);
}

/** Fill {placeholders}: fmt("Hi {name}", { name: "Mina" }). */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Best supported locale for an Accept-Language header or device language list. */
export function pickLocale(preferred: readonly string[], fallback: Locale = "en"): Locale {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split(/[-_]/)[0];
    if (isLocale(base)) return base;
  }
  return fallback;
}
export { localizeError, localizeIssues, localizeFieldErrors } from "./errors";
