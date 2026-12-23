import { PageHeader, Pager, Status, Table, Tabs, Toolbar } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { label } from "@/lib/format";
import { listParams } from "@/lib/list";
import { pageRows } from "@/lib/query";

const TYPES = ["all", "ai_voice_chat", "ai_alarm"] as const;

export default async function CallsPage({ searchParams }: PageProps<"/calls">) {
  const { db, t, f } = await requireAdmin();
  const p = await listParams(searchParams, TYPES);
  let q = db.from("calls").select("id, type, status, duration_seconds, disclosure_played, created_at, fan_creator_relationships(profiles(display_name), creators(handle))", { count: "exact" });
  q = p.status === "all" ? q.in("type", ["ai_voice_chat", "ai_alarm"]) : q.eq("type", p.status);
  const r = await q.order("created_at", { ascending: false }).range(p.from, p.to);
  return (
    <>
      <PageHeader title={t.calls.title} subtitle={t.calls.subtitle} />
      <Toolbar><Tabs path="/calls" current={p.status} options={TYPES.map((k) => ({ value: k, label: k === "all" ? t.common.all : t.terms[k] }))} /></Toolbar>
      <Table caption={t.calls.title} rows={pageRows(r, p, "/calls")} filtered={p.status !== "all"} cols={[
        { head: t.cols.kind, cell: (x) => label(t.terms, x.type) },
        { head: t.cols.fan, cell: (x) => x.fan_creator_relationships?.profiles?.display_name ?? "—" },
        { head: t.cols.creator, cell: (x) => `@${x.fan_creator_relationships?.creators?.handle ?? "—"}` },
        { head: t.cols.status, cell: (x) => <Status value={x.status} /> },
        { head: t.cols.duration, right: true, cell: (x) => f.duration(x.duration_seconds) },
        { head: t.cols.disclosure, cell: (x) => (x.status === "completed" || x.status === "in_progress" ? (x.disclosure_played ? t.common.yes : t.common.no) : "—") },
        { head: t.cols.when, cell: (x) => <span className="whitespace-nowrap">{f.dateTime(x.created_at)}</span> },
      ]} />
      <Pager path="/calls" page={p.page} total={r.count ?? 0} params={{ status: p.status }} />
    </>
  );
}
