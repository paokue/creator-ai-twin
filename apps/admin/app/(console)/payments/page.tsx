import { PageHeader, Pager, Status, Table, Tabs, TextLink, Toolbar } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { listParams } from "@/lib/list";
import { pageRows } from "@/lib/query";

const STATUSES = ["all", "succeeded", "pending", "failed", "refunded"] as const;

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  const { db, t, f } = await requireAdmin();
  const p = await listParams(searchParams, STATUSES);
  let q = db.from("payments").select("id, amount_minor, currency, status, provider, created_at, fan_id, profiles(display_name), products(name)", { count: "exact" });
  if (p.status !== "all") q = q.eq("status", p.status);
  const r = await q.order("created_at", { ascending: false }).range(p.from, p.to);
  return (
    <>
      <PageHeader title={t.payments.title} subtitle={t.payments.subtitle} />
      <Toolbar><Tabs path="/payments" current={p.status} options={STATUSES.map((s) => ({ value: s, label: s === "all" ? t.common.all : t.status[s] }))} /></Toolbar>
      <Table caption={t.payments.title} rows={pageRows(r, p, "/payments")} filtered={p.status !== "all"} cols={[
        { head: t.cols.fan, cell: (x) => <TextLink to={`/users/${x.fan_id}`}>{x.profiles?.display_name ?? "—"}</TextLink> },
        { head: t.cols.product, cell: (x) => x.products?.name ?? "—" },
        { head: t.cols.amount, right: true, cell: (x) => f.money(x.amount_minor, x.currency) },
        { head: t.cols.status, cell: (x) => <Status value={x.status} /> },
        { head: t.cols.provider, cell: (x) => x.provider },
        { head: t.cols.when, cell: (x) => <span className="whitespace-nowrap">{f.dateTime(x.created_at)}</span> },
      ]} />
      <p className="mt-3 text-sm text-ink-soft">{t.payments.refundNote}</p>
      <Pager path="/payments" page={p.page} total={r.count ?? 0} params={{ status: p.status }} />
    </>
  );
}
