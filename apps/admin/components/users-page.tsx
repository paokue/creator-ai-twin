import { requireAdmin } from "@/lib/admin";
import { PAGE_SIZE, listParams, type Search } from "@/lib/list";
import { pageRows } from "@/lib/query";
import { PageHeader, Pager, Person, SearchBox, Status, Table, Toolbar } from "./ui";

/** Fans and Creators share one list; creators get their handle, verification and AI status. */
export async function UsersPage({ role, searchParams }: { role: "fan" | "creator"; searchParams: Search }) {
  const { db, t, f } = await requireAdmin();
  const p = await listParams(searchParams, ["all"]);
  const path = role === "fan" ? "/fans" : "/creators";
  const rows = pageRows(await db.rpc("admin_list_users", { p_role: role, p_q: p.q.replace(/^@/, ""), p_limit: PAGE_SIZE, p_offset: p.from }), p, path);
  const U = t.users;
  return (
    <>
      <PageHeader title={role === "fan" ? U.fansTitle : U.creatorsTitle} subtitle={role === "fan" ? U.fansSubtitle : U.creatorsSubtitle} />
      <Toolbar><SearchBox path={path} q={p.q} placeholder={U.searchPh} /></Toolbar>
      <Table caption={path} rows={rows} filtered={Boolean(p.q)} cols={[
        { head: t.cols.name, cell: (u) => <Person href={`/users/${u.id}`} name={u.display_name} sub={u.handle ? `@${u.handle}` : undefined} /> },
        { head: t.cols.email, cell: (u) => u.email },
        ...(role === "creator" ? [
          { head: t.verifications.title, cell: (u: (typeof rows)[number]) => <Status value={u.verification_status} /> },
          { head: t.cols.ai, cell: (u: (typeof rows)[number]) => <Status value={u.twin_status} /> },
        ] : []),
        { head: t.cols.joined, cell: (u) => <span className="whitespace-nowrap">{f.date(u.created_at)}</span> },
        { head: t.cols.lastSignIn, cell: (u) => <span className="whitespace-nowrap">{f.dateTime(u.last_sign_in_at)}</span> },
        { head: t.cols.status, cell: (u) => <Status value={u.is_suspended ? "suspended" : "active"} /> },
      ]} />
      <Pager path={path} page={p.page} total={rows[0]?.total ?? 0} params={{ q: p.q }} />
    </>
  );
}
