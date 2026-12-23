import { devHost } from './dev-host';
import { supabase } from './supabase';

const BASE = devHost(process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3000/api');
/** The website (same server as the API). */
export const SITE = BASE.replace(/\/api\/?$/, '');

/** Error from our API, carrying the server's `{ error: { code } }`. */
export class ApiError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Calls the Next.js API with the user's Supabase JWT (spec 8). */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(data.session ? { authorization: `Bearer ${data.session.access_token}` } : {}),
      ...init.headers,
    },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.error?.message ?? `Request failed (${res.status})`, body?.error?.code ?? 'error', res.status);
  // A successful status without readable JSON means something is wrong with the server: treat it as an error.
  if (body === null) throw new ApiError('Unexpected response from the server', 'bad_response', res.status);
  return body as T;
}
