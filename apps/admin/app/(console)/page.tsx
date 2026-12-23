import { fmt } from "@twinme/shared";
import { BadgeCheck, Flag, ShieldAlert, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { AuditTable } from "@/components/audit-table";
import { SignupsChart } from "@/components/signups-chart";
import { Card, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { must } from "@/lib/query";

type Overview = {
  fans: number; creators: number; live_ais: number; suspended: number; messages_7d: number;
  open_reports: number; oldest_report: string | null; open_moderation: number; escalated: number; in_review: number;
  signups: { day: string; count: number }[];
};

export default async function OverviewPage() {
  const { db, t, f, me } = await requireAdmin();
  const [overview, recent] = await Promise.all([
    db.rpc("admin_overview", { p_tz: me.timezone }),
    db.from("audit_log").select("*").like("action", "admin.%").order("id", { ascending: false }).limit(6),
  ]);
  const o = must(overview) as unknown as Overview;
  const T = t.overview;
  return (
    <>
      <PageHeader title={T.title} subtitle={T.subtitle} />
      <section aria-label={T.queues} className="grid gap-3 sm:grid-cols-3">
        <Queue href="/reports" icon={Flag} name={T.reports} n={o.open_reports} clear={T.allClear} hint={o.oldest_report ? fmt(T.reportsHint, { when: f.date(o.oldest_report) }) : ""} />
        <Queue href="/moderation" icon={ShieldAlert} name={T.moderation} n={o.open_moderation} clear={T.allClear} hint={o.escalated ? fmt(T.moderationHint, { n: o.escalated }) : ""} urgent={o.escalated > 0} />
        <Queue href="/verifications" icon={BadgeCheck} name={T.verifications} n={o.in_review} clear={T.allClear} hint="" />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <Card title={T.platform}>
          <dl>
            {([[T.fans, o.fans], [T.creators, o.creators], [T.liveAis, o.live_ais], [T.messages, o.messages_7d], [T.suspended, o.suspended]] as const).map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between border-b border-line py-2.5 last:border-0">
                <dt className="text-ink-soft">{k}</dt><dd className="text-lg font-bold tabular-nums">{f.number(v)}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card title={T.signups} note={fmt(T.signupsTotal, { n: f.number(o.signups.reduce((s, d) => s + d.count, 0)) })}>
          <SignupsChart dayHead={T.day} countHead={T.count} tableLabel={t.common.showAsTable}
            days={o.signups.map((d) => ({ key: d.day, count: d.count, long: f.day(d.day), short: f.day(d.day, { month: "numeric", day: "numeric" }) }))} />
        </Card>
      </div>

      <h2 className="mb-3 mt-8 font-bold">{T.recent}</h2>
      <AuditTable rows={must(recent)} />
    </>
  );
}

function Queue({ href, icon: Icon, name, n, hint, clear, urgent }: { href: string; icon: LucideIcon; name: string; n: number; hint: string; clear: string; urgent?: boolean }) {
  return (
    <Link href={href} className="rounded-2xl bg-white p-5 transition-colors hover:bg-[#fffaf5]">
      <span className="flex items-center gap-2 font-semibold text-ink-soft"><Icon size={18} aria-hidden />{name}</span>
      <span className="mt-2 block text-4xl font-bold">{n}</span>
      <span className={`mt-1 block text-sm ${urgent ? "font-semibold text-danger" : "text-ink-soft"}`}>{n === 0 ? clear : hint || "\u00a0"}</span>
    </Link>
  );
}
