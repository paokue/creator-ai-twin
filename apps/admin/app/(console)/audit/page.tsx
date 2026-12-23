import { AuditTable } from "@/components/audit-table";
import { PageHeader, Pager, Tabs, Toolbar } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { listParams } from "@/lib/list";
import { pageRows } from "@/lib/query";

export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  const { db, t } = await requireAdmin();
  const p = await listParams(searchParams, ["admin", "all"]);
  let q = db.from("audit_log").select("*", { count: "exact" });
  if (p.status === "admin") q = q.like("action", "admin.%");
  const r = await q.order("id", { ascending: false }).range(p.from, p.to);
  return (
    <>
      <PageHeader title={t.audit.title} subtitle={t.audit.subtitle} />
      <Toolbar><Tabs path="/audit" current={p.status} options={[{ value: "admin", label: t.audit.adminOnly }, { value: "all", label: t.audit.everything }]} /></Toolbar>
      <AuditTable rows={pageRows(r, p, "/audit")} />
      <Pager path="/audit" page={p.page} total={r.count ?? 0} params={{ status: p.status }} />
    </>
  );
}
