import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { getI18n } from "@/lib/admin";
import { label } from "@/lib/format";
import { PAGE_SIZE } from "@/lib/list";
import { fmt } from "@twinme/shared";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-ink-soft">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Card({ title, note, children, className = "" }: { title?: string; note?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl bg-white p-5 ${className}`}>
      {title && <h2 className="font-bold">{title}</h2>}
      {note && <p className="mt-0.5 text-sm text-ink-soft">{note}</p>}
      <div className={title ? "mt-4" : ""}>{children}</div>
    </section>
  );
}

const TONES: Record<string, string> = {
  good: "bg-[#e3f5ec] text-[#12643f]",
  warn: "bg-[#fff0d1] text-[#7a4b00]",
  bad: "bg-[#fde7e4] text-[#a3231a]",
  info: "bg-[#ece7f5] text-[#4b2f78]",
  none: "bg-sand text-ink-soft",
};
const TONE_OF: Record<string, keyof typeof TONES> = {
  active: "good", live: "good", ready: "good", verified: "good", accepted: "good", succeeded: "good", completed: "good", actioned: "good", passed: "good", paid: "good", reviewed: "good",
  in_review: "warn", processing: "warn", reviewing: "warn", training: "warn", review: "warn", past_due: "warn", rewritten: "warn", manual_review: "warn", flagged: "warn", in_progress: "warn", ringing: "warn", waiting: "warn",
  suspended: "bad", rejected: "bad", blocked: "bad", escalated: "bad", failed: "bad", held: "bad", open: "bad",
  paused: "info", refunded: "info", missed: "info",
};

export async function Status({ value }: { value: string | null | undefined }) {
  const { t } = await getI18n();
  if (!value) return <>—</>;
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${TONES[TONE_OF[value] ?? "none"]}`}>
      {label(t.status, value)}
    </span>
  );
}

export type Column<T> = { head: string; cell: (row: T) => React.ReactNode; right?: boolean };

/** Every list in the console. Scrolls sideways on small screens instead of breaking the page. */
export async function Table<T extends { id: string | number }>({ rows, cols, caption, filtered }: { rows: T[]; cols: Column<T>[]; caption: string; filtered?: boolean }) {
  const { t } = await getI18n();
  if (!rows.length) return <p className="rounded-2xl bg-white px-5 py-14 text-center text-ink-soft">{filtered ? t.common.noMatch : t.common.none}</p>;
  return (
    <div className="overflow-x-auto rounded-2xl bg-white" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-line text-[13px] text-ink-soft">
            {cols.map((c, i) => (
              <th key={i} scope="col" className={`whitespace-nowrap px-4 py-3 font-semibold ${c.right ? "text-right" : ""}`}>{c.head}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-line/70 last:border-0 hover:bg-canvas/70">
              {cols.map((c, i) => (
                <td key={i} className={`px-4 py-3 align-middle ${c.right ? "text-right tabular-nums" : ""}`}>{c.cell(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const href = (path: string, params: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (v ? [[k, String(v)]] : [])));
  return q.size ? `${path}?${q}` : path;
};

/** Filter tabs, kept in the URL so a filtered list can be shared or refreshed. */
export function Tabs({ path, current, q, options }: { path: string; current: string; q?: string; options: { value: string; label: string }[] }) {
  return (
    <nav className="flex flex-wrap gap-1 rounded-xl bg-sand p-1" aria-label={path}>
      {options.map((o) => (
        <Link key={o.value} href={href(path, { status: o.value, q })} aria-current={o.value === current ? "page" : undefined}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${o.value === current ? "bg-white text-ink" : "text-ink-soft hover:text-ink"}`}>
          {o.label}
        </Link>
      ))}
    </nav>
  );
}

export async function SearchBox({ path, q, placeholder }: { path: string; q: string; placeholder: string }) {
  const { t } = await getI18n();
  return (
    <form action={path} role="search" className="flex w-full max-w-md items-center gap-2 rounded-xl bg-white px-3">
      <Search size={17} className="shrink-0 text-ink-soft" aria-hidden />
      <input key={q} name="q" defaultValue={q} placeholder={placeholder} aria-label={placeholder} maxLength={80} className="min-w-0 flex-1 bg-transparent py-2.5 outline-none" />
      {q && <Link href={path} className="text-sm font-semibold text-ink-soft hover:text-ink">{t.common.clear}</Link>}
      <button className="text-sm font-semibold text-coral-deep">{t.common.search}</button>
    </form>
  );
}

export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center justify-between gap-3">{children}</div>;
}

export async function Pager({ path, page, total, params = {} }: { path: string; page: number; total: number; params?: Record<string, string> }) {
  const { t } = await getI18n();
  if (total <= PAGE_SIZE && page === 1) return null;
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = "inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 font-semibold hover:bg-sand";
  const off = "inline-flex items-center gap-1 px-3 py-1.5 text-ink-soft/50";
  return (
    <div className="mt-4 flex items-center justify-between text-sm">
      <span className="text-ink-soft">
        {fmt(t.common.range, { from: total ? Math.min((page - 1) * PAGE_SIZE + 1, total) : 0, to: Math.min(page * PAGE_SIZE, total), total })}
      </span>
      <span className="flex gap-2">
        {page > 1 ? <Link className={link} href={href(path, { ...params, page: page - 1 })}><ChevronLeft size={16} aria-hidden />{t.common.prev}</Link>
          : <span className={off}><ChevronLeft size={16} aria-hidden />{t.common.prev}</span>}
        {page < last ? <Link className={link} href={href(path, { ...params, page: page + 1 })}>{t.common.next}<ChevronRight size={16} aria-hidden /></Link>
          : <span className={off}>{t.common.next}<ChevronRight size={16} aria-hidden /></span>}
      </span>
    </div>
  );
}

export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
      {items.map(([k, v]) => (
        <div key={k} className="sm:contents">
          <dt className="text-sm text-ink-soft sm:py-0.5">{k}</dt>
          <dd className="min-w-0 break-words font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Person({ href: to, name, sub }: { href: string; name: string; sub?: string | null }) {
  return (
    <Link href={to} className="group inline-flex items-center gap-3">
      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sand text-sm font-bold text-ink-soft">{[...name][0]?.toUpperCase()}</span>
      <span className="min-w-0">
        <span className="block whitespace-nowrap font-semibold group-hover:text-coral-deep">{name}</span>
        {sub && <span className="block text-[13px] text-ink-soft">{sub}</span>}
      </span>
    </Link>
  );
}

export function Note({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "bad" }) {
  return <p className={`mb-4 rounded-xl px-4 py-3 text-sm ${TONES[tone]}`}>{children}</p>;
}

export const TextLink = ({ to, children }: { to: string; children: React.ReactNode }) => (
  <Link href={to} className="font-semibold text-coral-deep hover:underline">{children}</Link>
);
