import type { AdminLocale } from "@twinme/shared/admin";

/** Dates in the admin's own time zone, money in the currency's own units. */
export function formatters(lang: AdminLocale, timeZone: string) {
  const loc = lang === "ko" ? "ko-KR" : "en-US";
  const dt = new Intl.DateTimeFormat(loc, { dateStyle: "medium", timeStyle: "short", timeZone });
  const d = new Intl.DateTimeFormat(loc, { dateStyle: "medium", timeZone });
  const n = new Intl.NumberFormat(loc);
  return {
    dateTime: (v: string | null | undefined) => (v ? dt.format(new Date(v)) : "—"),
    date: (v: string | null | undefined) => (v ? d.format(new Date(v)) : "—"),
    /** A calendar day ("2026-12-17"): never shifted by time zone. */
    day: (v: string | null | undefined, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) =>
      v ? new Intl.DateTimeFormat(loc, { ...opts, timeZone: "UTC" }).format(new Date(`${v}T00:00:00Z`)) : "—",
    number: (v: number | null | undefined) => n.format(v ?? 0),
    money: (minor: number, currency: string) => {
      const nf = new Intl.NumberFormat(loc, { style: "currency", currency });
      return nf.format(minor / 10 ** (nf.resolvedOptions().maximumFractionDigits ?? 2));
    },
    duration: (s: number | null) => (s == null ? "—" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`),
  };
}

/** Look up a label for a database value, falling back to the raw value. */
export const label = (map: object, key: string | null | undefined): string =>
  key ? ((map as Record<string, string>)[key] ?? key) : "—";
