import { pauseAi, resumeAi } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { PageHeader, Pager, Person, Status, Table, Tabs, Toolbar } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { listParams } from "@/lib/list";
import { pageRows } from "@/lib/query";

const STATUSES = ["all", "live", "draft", "training", "review", "paused"] as const;

export default async function AisPage({ searchParams }: PageProps<"/ais">) {
  const { db, t, f } = await requireAdmin();
  const p = await listParams(searchParams, STATUSES);
  let q = db.from("twins").select("id, status, admin_hold_at, languages, published_at, creators!inner(handle, profile_id, profiles(display_name), fan_creator_relationships(count))", { count: "exact" });
  if (p.status !== "all") q = q.eq("status", p.status);
  const r = await q.order("created_at", { ascending: false }).range(p.from, p.to);
  return (
    <>
      <PageHeader title={t.ais.title} subtitle={t.ais.subtitle} />
      <Toolbar><Tabs path="/ais" current={p.status} options={STATUSES.map((s) => ({ value: s, label: s === "all" ? t.common.all : t.status[s] }))} /></Toolbar>
      <Table caption={t.ais.title} rows={pageRows(r, p, "/ais")} filtered={p.status !== "all"} cols={[
        { head: t.cols.creator, cell: (x) => <Person href={`/users/${x.creators.profile_id}`} name={x.creators.profiles?.display_name ?? "—"} sub={`@${x.creators.handle}`} /> },
        { head: t.cols.status, cell: (x) => <Status value={x.admin_hold_at ? "held" : x.status} /> },
        { head: t.cols.languages, cell: (x) => (x.languages ?? []).join(", ").toUpperCase() },
        { head: t.cols.fans, right: true, cell: (x) => f.number(x.creators.fan_creator_relationships[0]?.count) },
        { head: t.cols.published, cell: (x) => <span className="whitespace-nowrap">{f.date(x.published_at)}</span> },
        { head: "", right: true, cell: (x) => x.status === "deleted" ? null : x.admin_hold_at
          ? <ActionButton small label={t.ais.resume} body={t.ais.resumeBody} action={resumeAi.bind(null, x.id)} />
          : <ActionButton small tone="danger" label={t.ais.pause} body={t.ais.pauseBody} action={pauseAi.bind(null, x.id)} /> },
      ]} />
      <Pager path="/ais" page={p.page} total={r.count ?? 0} params={{ status: p.status }} />
    </>
  );
}
