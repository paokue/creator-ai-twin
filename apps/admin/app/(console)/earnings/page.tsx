import { PageHeader, Pager, Status, Table, TextLink } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { listParams } from "@/lib/list";
import { pageRows } from "@/lib/query";

export default async function EarningsPage({ searchParams }: PageProps<"/earnings">) {
  const { db, t, f } = await requireAdmin();
  const p = await listParams(searchParams, ["all"]);
  const r = await db.from("creator_earnings").select("id, gross_minor, platform_fee_minor, net_minor, currency, payout_status, created_at, creators(handle, profile_id)", { count: "exact" })
    .order("created_at", { ascending: false }).range(p.from, p.to);
  return (
    <>
      <PageHeader title={t.earnings.title} subtitle={t.earnings.subtitle} />
      <Table caption={t.earnings.title} rows={pageRows(r, p, "/earnings")} cols={[
        { head: t.cols.creator, cell: (x) => (x.creators ? <TextLink to={`/users/${x.creators.profile_id}`}>{`@${x.creators.handle}`}</TextLink> : "—") },
        { head: t.cols.gross, right: true, cell: (x) => f.money(x.gross_minor, x.currency) },
        { head: t.cols.fee, right: true, cell: (x) => f.money(x.platform_fee_minor, x.currency) },
        { head: t.cols.net, right: true, cell: (x) => <b>{f.money(x.net_minor, x.currency)}</b> },
        { head: t.cols.payout, cell: (x) => <Status value={x.payout_status} /> },
        { head: t.cols.when, cell: (x) => f.dateTime(x.created_at) },
      ]} />
      <Pager path="/earnings" page={p.page} total={r.count ?? 0} />
    </>
  );
}
