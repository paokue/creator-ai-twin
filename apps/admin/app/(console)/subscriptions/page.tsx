import { PageHeader, Pager, Status, Table, Tabs, TextLink, Toolbar } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { listParams } from "@/lib/list";
import { pageRows } from "@/lib/query";

const STATUSES = ["all", "active", "past_due", "canceled"] as const;

export default async function SubscriptionsPage({ searchParams }: PageProps<"/subscriptions">) {
  const { db, t, f } = await requireAdmin();
  const p = await listParams(searchParams, STATUSES);
  let q = db.from("subscriptions").select("id, status, provider, current_period_end, fan_id, profiles(display_name), creators(handle, profile_id)", { count: "exact" });
  if (p.status !== "all") q = q.eq("status", p.status);
  const r = await q.order("created_at", { ascending: false }).range(p.from, p.to);
  return (
    <>
      <PageHeader title={t.subscriptions.title} subtitle={t.subscriptions.subtitle} />
      <Toolbar><Tabs path="/subscriptions" current={p.status} options={STATUSES.map((s) => ({ value: s, label: s === "all" ? t.common.all : t.status[s] }))} /></Toolbar>
      <Table caption={t.subscriptions.title} rows={pageRows(r, p, "/subscriptions")} filtered={p.status !== "all"} cols={[
        { head: t.cols.fan, cell: (x) => <TextLink to={`/users/${x.fan_id}`}>{x.profiles?.display_name ?? "—"}</TextLink> },
        { head: t.cols.creator, cell: (x) => (x.creators ? <TextLink to={`/users/${x.creators.profile_id}`}>{`@${x.creators.handle}`}</TextLink> : "—") },
        { head: t.cols.status, cell: (x) => <Status value={x.status} /> },
        { head: t.cols.renews, cell: (x) => f.date(x.current_period_end) },
        { head: t.cols.provider, cell: (x) => x.provider },
      ]} />
      <Pager path="/subscriptions" page={p.page} total={r.count ?? 0} params={{ status: p.status }} />
    </>
  );
}
