import { label } from "@/lib/format";
import { requireAdmin } from "@/lib/admin";
import { must } from "@/lib/query";
import { Table, TextLink } from "./ui";

type Entry = { id: number; actor_id: string | null; action: string; target_type: string | null; target_id: string | null; metadata: unknown; created_at: string | null };
const LINKED = ["user", "creator", "twin", "report", "conversation"];

/** Audit entries with the actor's name and a link to what was affected. */
export async function AuditTable({ rows, compact }: { rows: Entry[]; compact?: boolean }) {
  const { db, t, f } = await requireAdmin();
  const ids = [...new Set(rows.flatMap((r) => r.actor_id ?? []))];
  const people = ids.length ? must(await db.from("profiles").select("id, display_name").in("id", ids)) : [];
  const names = new Map(people.map((p) => [p.id, p.display_name]));
  const reason = (m: unknown) => (m && typeof m === "object" && "reason" in m ? String(m.reason) : "");
  return (
    <Table caption={t.audit.title} rows={rows} cols={[
      { head: t.cols.when, cell: (r) => <span className="whitespace-nowrap">{f.dateTime(r.created_at)}</span> },
      { head: t.cols.who, cell: (r) => (r.actor_id ? (names.get(r.actor_id) ?? "—") : t.audit.systemActor) },
      { head: t.cols.action, cell: (r) => <code className="font-mono text-[13px]">{r.action}</code> },
      { head: t.cols.target, cell: (r) => {
        const name = label(t.terms, r.target_type);
        return r.target_id && r.target_type && LINKED.includes(r.target_type) ? <TextLink to={`/go/${r.target_type}/${r.target_id}`}>{name}</TextLink> : name;
      } },
      ...(compact ? [] : [{ head: t.cols.reason, cell: (r: Entry) => <span className="line-clamp-2 min-w-40 text-ink-soft">{reason(r.metadata) || "—"}</span> }]),
    ]} />
  );
}
