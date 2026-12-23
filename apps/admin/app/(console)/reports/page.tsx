import { PageHeader, Pager, Status, Table, Tabs, TextLink, Toolbar } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { label } from "@/lib/format";
import { listParams } from "@/lib/list";
import { pageRows } from "@/lib/query";

const STATUSES = ["todo", "actioned", "dismissed", "all"] as const;

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const { db, t, f } = await requireAdmin();
  const p = await listParams(searchParams, STATUSES);
  let q = db.from("reports").select("*, reporter:profiles!reports_reporter_id_fkey(display_name)", { count: "exact" });
  if (p.status === "todo") q = q.in("status", ["open", "reviewing"]).order("created_at");
  else q = (p.status === "all" ? q : q.eq("status", p.status)).order("created_at", { ascending: false });
  const r = await q.range(p.from, p.to);
  return (
    <>
      <PageHeader title={t.reports.title} subtitle={t.reports.subtitle} />
      <Toolbar>
        <Tabs path="/reports" current={p.status} options={[
          { value: "todo", label: t.status.open }, { value: "actioned", label: t.status.actioned }, { value: "dismissed", label: t.status.dismissed }, { value: "all", label: t.common.all },
        ]} />
      </Toolbar>
      <Table caption={t.reports.title} rows={pageRows(r, p, "/reports")} filtered={p.status !== "all"} cols={[
        { head: t.cols.reason, cell: (x) => <TextLink to={`/reports/${x.id}`}>{label(t.terms, x.reason)}</TextLink> },
        { head: t.reports.about, cell: (x) => label(t.terms, x.subject_type) },
        { head: t.cols.details, cell: (x) => <span className="line-clamp-1 max-w-72 text-ink-soft">{x.details ?? "—"}</span> },
        { head: t.cols.reporter, cell: (x) => x.reporter?.display_name ?? t.reports.anonymous },
        { head: t.cols.when, cell: (x) => <span className="whitespace-nowrap">{f.dateTime(x.created_at)}</span> },
        { head: t.cols.status, cell: (x) => <Status value={x.status} /> },
      ]} />
      <Pager path="/reports" page={p.page} total={r.count ?? 0} params={{ status: p.status }} />
    </>
  );
}
