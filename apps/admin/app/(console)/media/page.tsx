import { openFile } from "@/app/actions";
import { Reveal } from "@/components/reveal";
import { PageHeader, Pager, Status, Table, Tabs, Toolbar } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { label } from "@/lib/format";
import { listParams } from "@/lib/list";
import { pageRows } from "@/lib/query";

const KINDS = ["all", "image", "audio"] as const;

export default async function MediaPage({ searchParams }: PageProps<"/media">) {
  const { db, t, f } = await requireAdmin();
  const p = await listParams(searchParams, KINDS);
  let q = db.from("generated_media").select("id, kind, has_visible_ai_badge, c2pa_manifest_id, moderation_status, created_at, scene_catalog(label), twins(creators(handle))", { count: "exact" });
  if (p.status !== "all") q = q.eq("kind", p.status);
  const r = await q.order("created_at", { ascending: false }).range(p.from, p.to);
  const yes = (v: unknown) => (v ? t.common.yes : t.common.no);
  return (
    <>
      <PageHeader title={t.media.title} subtitle={t.media.subtitle} />
      <Toolbar><Tabs path="/media" current={p.status} options={KINDS.map((k) => ({ value: k, label: k === "all" ? t.common.all : t.terms[k] }))} /></Toolbar>
      <Table caption={t.media.title} rows={pageRows(r, p, "/media")} filtered={p.status !== "all"} cols={[
        { head: t.cols.creator, cell: (x) => `@${x.twins?.creators?.handle ?? "—"}` },
        { head: t.cols.kind, cell: (x) => label(t.terms, x.kind) },
        { head: t.cols.scene, cell: (x) => x.scene_catalog?.label ?? "—" },
        { head: t.cols.badge, cell: (x) => (x.kind === "image" ? yes(x.has_visible_ai_badge) : "—") },
        { head: t.cols.c2pa, cell: (x) => (x.kind === "image" ? yes(x.c2pa_manifest_id) : "—") },
        { head: t.cols.status, cell: (x) => <Status value={x.moderation_status} /> },
        { head: t.cols.when, cell: (x) => <span className="whitespace-nowrap">{f.dateTime(x.created_at)}</span> },
        { head: t.cols.file, cell: (x) => <Reveal label={t.common.view} action={openFile.bind(null, "generated_media", x.id)} /> },
      ]} />
      <p className="mt-3 text-sm text-ink-soft">{t.media.openNote}</p>
      <Pager path="/media" page={p.page} total={r.count ?? 0} params={{ status: p.status }} />
    </>
  );
}
