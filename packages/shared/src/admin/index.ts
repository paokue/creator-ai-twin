import type { Widen } from "../i18n";
import { adminEn } from "./en";
import { adminKo } from "./ko";

export type AdminDictionary = Widen<typeof adminEn>;
/** The staff console is in English and Korean only. */
export const ADMIN_LOCALES = ["en", "ko"] as const;
export type AdminLocale = (typeof ADMIN_LOCALES)[number];
export const isAdminLocale = (v: string | null | undefined): v is AdminLocale => v === "en" || v === "ko";
export const adminDictionaries: Record<AdminLocale, AdminDictionary> = { en: adminEn, ko: adminKo };
