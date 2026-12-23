import { openFile, revealMessage, reviewModeration } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { Reveal } from "@/components/reveal";
import { Note, PageHeader, Pager, Status, Table, Tabs, Toolbar } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { label } from "@/lib/format";
import { listParams } from "@/lib/list";
import { pageRows } from "@/lib/query";

const STATUSES = ["todo", "escalated", "blocked", "rewritten", "all"] as const;

/** Providers send a list (["sexual"]) or scores ({"sexual": 0.93}); show the strongest three. */
function labels(v: unknown, names: Record<string, string>) {
  if (!v || typeof v !== "object") return "—";
  const list: [string, unknown][] = Array.isArray(v) ? v.map((k) => [String(k), true])
    : Object.entries(v).filter(([, s]) => typeof s === "number" || s === true).sort((a, b) => Number(b[1]) - Number(a[1]));
  return list.slice(0, 3).map(([k, s]) => (names[k] ?? k.replaceAll("_", " ")) + (typeof s === "number" ? ` ${Math.round(s * 100)}%` : "")).join(", ") || "—";
}

export default async function ModerationPage({ searchParams }: PageProps<"/moderation">) {
  const { db, t, f } = await requireAdmin();
  const p = await listParams(searchParams, STATUSES);
  let q = db.from("moderation_events").select("*", { count: "exact" });
  // "escalated" sorts after "blocked", so descending puts possible crises first.
  if (p.status === "todo") q = q.in("action", ["blocked", "escalated"]).is("reviewed_at", null).order("action", { ascending: false });
  else if (p.status !== "all") q = q.eq("action", p.status);
  const [r, crisis] = await Promise.all([
    q.order("created_at", { ascending: false }).range(p.from, p.to),
    db.from("moderation_events").select("id", { count: "exact", head: true }).eq("action", "escalated").is("reviewed_at", null),
  ]);
  return (
    <>
      <PageHeader title={t.moderation.title} subtitle={t.moderation.subtitle} />
      <Toolbar>
        <Tabs path="/moderation" current={p.status} options={[
          { value: "todo", label: t.moderation.needsReview }, ...(["escalated", "blocked", "rewritten"] as const).map((s) => ({ value: s, label: t.status[s] })), { value: "all", label: t.common.all },
        ]} />
      </Toolbar>
      {p.status === "todo" && Boolean(crisis.count) && <Note tone="bad">{t.moderation.crisis}</Note>}
      <Table caption={t.moderation.title} rows={pageRows(r, p, "/moderation")} filtered={p.status !== "all"} cols={[
        { head: t.cols.action, cell: (x) => <Status value={x.action} /> },
        { head: t.cols.stage, cell: (x) => label(t.terms, x.stage) },
        { head: t.cols.labels, cell: (x) => labels(x.labels, t.terms) },
        { head: t.cols.when, cell: (x) => <span className="whitespace-nowrap">{f.dateTime(x.created_at)}</span> },
        { head: t.cols.what, cell: (x) => x.subject_type === "message" ? <Reveal label={t.reports.reveal} action={revealMessage.bind(null, x.subject_id)} />
          : x.subject_type === "media" ? <Reveal label={t.common.view} action={openFile.bind(null, "generated_media", x.subject_id)} /> : label(t.terms, x.subject_type) },
        { head: "", right: true, cell: (x) => x.reviewed_at ? <span title={x.review_note ?? undefined}><Status value="reviewed" /></span>
          : x.action === "blocked" || x.action === "escalated" ? <ActionButton small label={t.moderation.markReviewed} body={t.moderation.markBody} action={reviewModeration.bind(null, x.id)} /> : null },
      ]} />
      <p className="mt-3 text-sm text-ink-soft">{t.reports.revealNote}</p>
      <Pager path="/moderation" page={p.page} total={r.count ?? 0} params={{ status: p.status }} />
    </>
  );
}
