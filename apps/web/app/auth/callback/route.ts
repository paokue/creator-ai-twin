import { isLocale } from "@twinme/shared";
import { safeNext } from "@/lib/safe-next";
import { supabaseServer } from "@/lib/supabase/server";

/** A path only: behind the server's HTTPS proxy, request.url has the internal address (localhost:3000), not the public one. */
const redirectTo = (path: string) => new Response(null, { status: 307, headers: { Location: path } });

/** Return URL of Google and of the confirmation email: exchange the PKCE code for a session, then continue. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const nextParam = url.searchParams.get("next") ?? "";
  const seg = nextParam.split(/[/?#]/)[1];
  const lang = isLocale(seg) ? seg : "en";
  const next = safeNext(nextParam, `/${lang}/dashboard`);
  // The link in the confirmation email ends here too. It only signs in on the browser that signed up.
  const failed = url.searchParams.get("flow") === "email" ? "email_link" : "google";

  if (code) {
    const supabase = await supabaseServer();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("date_of_birth")
        .eq("id", data.user.id)
        .single();
      const dest = profile?.date_of_birth ? next : `/${lang}/complete-profile?next=${encodeURIComponent(next)}`;
      return redirectTo(dest);
    }
  }
  return redirectTo(`/${lang}/login?error=${failed}`);
}
