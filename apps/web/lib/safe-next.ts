import { isLocale } from "@twinme/shared";

/** Where to go after signing in: only our own pages (/en/..., /ko/..., /vi/...), never another site. */
export function safeNext(next: string | null | undefined, fallback: string): string {
  return next?.startsWith("/") && isLocale(next.split(/[/?#]/)[1]) ? next : fallback;
}
