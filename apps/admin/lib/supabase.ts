import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@twinme/shared";
import { cookies } from "next/headers";
import { AUTH_COOKIE, supabaseAnonKey, supabaseUrl } from "./env";

/** The signed-in admin's own client: RLS applies, so a non-admin session reads nothing. */
export async function adminDb() {
  const store = await cookies();
  return createServerClient<Database>(supabaseUrl(), supabaseAnonKey(), {
    cookieOptions: AUTH_COOKIE,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) store.set(name, value, options);
        } catch {
          // Called while rendering a page: proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

/** Short-lived link to a private file. Call only after admin_open_file() has logged the access. */
export async function signPrivateFile(bucket: string, path: string) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  const service = createClient(supabaseUrl(), key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await service.storage.from(bucket).createSignedUrl(path, 60);
  return data?.signedUrl ?? null;
}
