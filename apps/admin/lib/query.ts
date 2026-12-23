import "server-only";
import { redirect } from "next/navigation";

/** Unwrap a query, or show the page's error screen. Failing loudly beats an empty list that looks "all clear". */
export function must<T>(r: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (r.error || r.data == null) throw new Error(r.error?.message ?? "No data");
  return r.data as NonNullable<T>;
}

/** One page of a list. A page past the end (its last item was just handled) goes back to the first page. */
export function pageRows<T>(r: { data: T[] | null; error: { message: string; code?: string } | null }, p: { page: number; q: string; status: string }, path: string): T[] {
  if (p.page > 1 && (r.error?.code === "PGRST103" || r.data?.length === 0)) redirect(`${path}?${new URLSearchParams({ status: p.status, q: p.q })}`);
  return must(r);
}

export const isUuid = (v: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
