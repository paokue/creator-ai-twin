import { createServerClient } from "@supabase/ssr";
import { isLocale, pickLocale } from "@twinme/shared";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/dashboard", "/complete-profile", "/onboarding", "/identity"];

/**
 * 1. Locale routing: every page lives under /en, /ko or /vi. Bare paths redirect using the
 *    saved choice (NEXT_LOCALE cookie) or the browser's Accept-Language.
 * 2. Refresh the Supabase session cookie and optimistically guard signed-in pages.
 */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const first = path.split("/")[1] ?? "";

  if (!isLocale(first)) {
    const saved = request.cookies.get("NEXT_LOCALE")?.value;
    const browser = (request.headers.get("accept-language") ?? "")
      .split(",")
      .map((p) => p.split(";")[0]!.trim())
      .filter(Boolean);
    const lang = isLocale(saved) ? saved : pickLocale(browser);
    const url = request.nextUrl.clone();
    url.pathname = `/${lang}${path === "/" ? "" : path}`;
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          for (const { name, value } of toSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        },
      },
    },
  );
  const { data } = await supabase.auth.getUser();

  const rest = path.slice(first.length + 1) || "/";
  if (!data.user && PROTECTED.some((p) => rest.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = `/${first}/login`;
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // API routes and the OAuth callback handle themselves; skip Next internals and files.
  matcher: ["/((?!api|auth/|_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
