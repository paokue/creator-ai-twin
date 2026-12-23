import "server-only";
import { getDictionary, pickLocale } from "@twinme/shared";
import { adminDictionaries, type AdminLocale, isAdminLocale } from "@twinme/shared/admin";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { formatters } from "./format";
import { adminDb } from "./supabase";

export const LOCALE_COOKIE = "twinme-admin-lang";

/** Console language: saved choice, else the browser's (English or Korean). */
export const getI18n = cache(async () => {
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value;
  const accept = ((await headers()).get("accept-language") ?? "").split(",").map((p) => p.split(";")[0]!.trim()).filter(Boolean);
  const preferred = pickLocale(accept);
  const lang: AdminLocale = isAdminLocale(saved) ? saved : isAdminLocale(preferred) ? preferred : "en";
  return { lang, t: adminDictionaries[lang], base: getDictionary(lang) };
});

/** The current admin, or null. Checked against the database on every request. */
export const currentAdmin = cache(async () => {
  const db = await adminDb();
  const { data } = await db.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await db.from("profiles").select("id, display_name, role, is_suspended, timezone").eq("id", data.user.id).maybeSingle();
  if (!profile || profile.role !== "admin" || profile.is_suspended) return null;
  return { id: profile.id, name: profile.display_name, email: data.user.email ?? "", timezone: profile.timezone };
});

/** Every console page starts with this: who is asking, their database client, the wording and formatters. */
export async function requireAdmin() {
  const me = await currentAdmin();
  if (!me) redirect("/login");
  const { lang, t, base } = await getI18n();
  return { me, db: await adminDb(), lang, t, base, f: formatters(lang, me.timezone) };
}
