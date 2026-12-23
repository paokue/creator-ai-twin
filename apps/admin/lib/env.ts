function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} is not set (see .env.example)`);
  return value;
}
export const supabaseUrl = () => required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
export const supabaseAnonKey = () => required("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

/**
 * Own cookie name: cookies on localhost are shared between ports, so without this, signing in here
 * would replace the session on the creator website (and the other way round).
 */
export const AUTH_COOKIE = {
  name: "twinme-admin-auth",
  sameSite: "strict",
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;
