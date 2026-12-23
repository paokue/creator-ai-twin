import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getI18n, lp } from "@/lib/i18n";
import { supabaseServer } from "@/lib/supabase/server";

/** For creator pages: signed in, with a date of birth on file. Returns the creator's own row, if there is one yet. */
export async function creatorOnly(path: string) {
  await connection(); // reading the session needs the current time: never while prerendering
  const { lang } = await getI18n();
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`${lp(lang, "/login")}?next=${lp(lang, path)}`);
  const [{ data: profile }, { data: creator }] = await Promise.all([
    supabase.from("profiles").select("date_of_birth").eq("id", auth.user.id).single(),
    supabase.from("creators").select("verification_status").eq("profile_id", auth.user.id).maybeSingle(),
  ]);
  // A Google account that left before this step: its account type is decided there.
  if (profile && !profile.date_of_birth) redirect(`${lp(lang, "/complete-profile")}?next=${lp(lang, path)}`);
  return creator;
}
