"use client";
import type { Dictionary, Locale } from "@twinme/shared";
import { createContext, useContext } from "react";

const I18nContext = createContext<{ lang: Locale; t: Dictionary } | null>(null);

export function I18nProvider({ lang, t, children }: { lang: Locale; t: Dictionary; children: React.ReactNode }) {
  return <I18nContext.Provider value={{ lang, t }}>{children}</I18nContext.Provider>;
}

/** Client Components: current locale, dictionary, and a locale-prefixed path helper. */
export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  const lp = (path = "/") => (path === "/" ? `/${ctx.lang}` : `/${ctx.lang}${path}`);
  return { ...ctx, lp };
}
