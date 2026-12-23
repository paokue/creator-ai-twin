import { notFound } from "next/navigation";
import { openFile, pauseAi, revealMessage, updateReport } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { Reveal } from "@/components/reveal";
import { Card, Facts, PageHeader, Status, TextLink } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { label } from "@/lib/format";
import { isUuid } from "@/lib/query";

export default async function ReportPage({ params }: PageProps<"/reports/[id]">) {
  const { id } = await params;
  const { db, t, f } = await requireAdmin();
  if (!isUuid(id)) notFound();
  const { data: r } = await db.from("reports")
    .select("*, reporter:profiles!reports_reporter_id_fkey(id, display_name), resolver:profiles!reports_resolved_by_fkey(display_name)").eq("id", id).maybeSingle();
  if (!r) notFound();
  const T = t.reports;
  const closed = r.status === "actioned" || r.status === "dismissed";
  const ai = r.subject_type === "twin" ? (await db.from("twins").select("id, status, admin_hold_at").eq("id", r.subject_id).maybeSingle()).data : null;

  return (
    <>
      <PageHeader title={label(t.terms, r.reason)} subtitle={`${label(t.terms, r.subject_type)} · ${f.dateTime(r.created_at)}`}>
        {closed ? (
          <ActionButton label={T.reopen} body={T.subtitle} reason="optional" action={updateReport.bind(null, id, "open")} />
        ) : (
          <>
            {r.status === "open" && <ActionButton label={T.start} body={T.subtitle} reason="none" action={updateReport.bind(null, id, "reviewing")} />}
            <ActionButton label={T.dismiss} body={T.dismissBody} action={updateReport.bind(null, id, "dismissed")} />
            <ActionButton label={T.act} body={T.actBody} tone="primary" action={updateReport.bind(null, id, "actioned")} />
          </>
        )}
      </PageHeader>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card title={t.cols.details}>
          <Facts items={[
            [t.cols.status, <Status key="s" value={r.status} />],
            [T.reportedBy, r.reporter ? <TextLink key="r" to={`/users/${r.reporter.id}`}>{r.reporter.display_name}</TextLink> : T.anonymous],
            [t.cols.details, r.details ?? "—"],
            ...(closed ? ([[T.outcome, r.resolution_note ?? "—"], [t.cols.who, `${r.resolver?.display_name ?? "—"} · ${f.dateTime(r.resolved_at)}`]] as [string, string][]) : []),
          ]} />
        </Card>
        <Card title={T.evidence} note={r.subject_type === "message" ? T.revealNote : undefined}>
          <div className="flex flex-wrap items-center gap-3">
            {r.subject_type === "message" && <Reveal label={T.reveal} action={revealMessage.bind(null, r.subject_id)} />}
            {r.subject_type === "media" && <Reveal label={t.common.view} action={openFile.bind(null, "generated_media", r.subject_id)} />}
            {["user", "twin", "creator"].includes(r.subject_type) && <TextLink to={`/go/${r.subject_type}/${r.subject_id}`}>{T.goTo}</TextLink>}
            {ai && (ai.admin_hold_at ? <Status value="held" /> : <><Status value={ai.status} /><ActionButton small tone="danger" label={t.ais.pause} body={t.ais.pauseBody} action={pauseAi.bind(null, ai.id)} /></>)}
          </div>
        </Card>
      </div>
    </>
  );
}
