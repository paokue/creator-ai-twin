import "server-only";
import { createClient, type User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { publicEnv } from "./env";
import { supabaseServer } from "./supabase/server";

/** Spec 8: errors are `{ error: { code, message } }`. */
export function apiError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

/**
 * Authenticated user for an API request: `Authorization: Bearer <jwt>` (mobile)
 * or the cookie session (web dashboard). Returns a user-scoped client so RLS applies.
 */
export async function requireUser(req: Request) {
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) {
    const token = auth.slice(7);
    const supabase = createClient(publicEnv.supabaseUrl(), publicEnv.supabaseAnonKey(), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) return { error: apiError(401, "unauthorized", "Invalid or expired token") } as const;
    return { user: data.user as User, supabase } as const;
  }
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: apiError(401, "unauthorized", "Sign in required") } as const;
  return { user: data.user, supabase } as const;
}

export async function parseBody<T extends z.ZodType>(req: Request, schema: T) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { error: apiError(400, "invalid_json", "Body must be JSON") } as const;
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { error: apiError(422, "validation_failed", parsed.error.issues.map((i) => i.message).join("; ")) } as const;
  }
  return { data: parsed.data as z.infer<T> } as const;
}
