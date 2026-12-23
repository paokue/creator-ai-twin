import { Note, PageHeader, Status, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { must } from "@/lib/query";

export default async function AdminsPage() {
  const { db, t, f } = await requireAdmin();
  const rows = must(await db.rpc("admin_list_users", { p_role: "admin", p_limit: 100 }));
  return (
    <>
      <PageHeader title={t.admins.title} subtitle={t.admins.subtitle} />
      <Note>{t.admins.note}</Note>
      <Table caption={t.admins.title} rows={rows} cols={[
        { head: t.cols.name, cell: (u) => <span className="font-semibold">{u.display_name}</span> },
        { head: t.cols.email, cell: (u) => u.email },
        { head: t.cols.lastSignIn, cell: (u) => f.dateTime(u.last_sign_in_at) },
        { head: t.cols.status, cell: (u) => <Status value={u.is_suspended ? "suspended" : "active"} /> },
      ]} />
    </>
  );
}
