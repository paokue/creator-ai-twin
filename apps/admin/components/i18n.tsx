"use client";
import type { Locale } from "@twinme/shared";
import type { AdminDictionary } from "@twinme/shared/admin";
import { createContext, use } from "react";

type Value = { lang: Locale; t: AdminDictionary; cancel: string; signOut: string };
const Ctx = createContext<Value | null>(null);

export function AdminI18nProvider({ value, children }: { value: Value; children: React.ReactNode }) {
  return <Ctx value={value}>{children}</Ctx>;
}

export function useAdminI18n() {
  const v = use(Ctx);
  if (!v) throw new Error("useAdminI18n must be used inside AdminI18nProvider");
  return v;
}
