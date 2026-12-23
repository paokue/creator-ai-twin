export const PAGE_SIZE = 25;
export type Search = Promise<Record<string, string | string[] | undefined>>;

/** Reads ?page, ?q and ?status; a status outside `allowed` falls back to the first. */
export async function listParams<T extends string>(search: Search, allowed: readonly T[]) {
  const sp = await search;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) ?? "";
  const page = Math.max(1, Math.min(10_000, Number.parseInt(one("page"), 10) || 1));
  const status = allowed.find((a) => a === one("status")) ?? allowed[0]!;
  const from = (page - 1) * PAGE_SIZE;
  return { page, q: one("q").slice(0, 80), status, from, to: from + PAGE_SIZE - 1 };
}
