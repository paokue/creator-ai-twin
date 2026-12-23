import { openFile, reviewPublish, reviewVerification } from "@/app/actions";
import { CREATOR_PERMISSIONS, getDictionary, type CreatorPermission } from "@twinme/shared";
import { ActionButton } from "@/components/action-button";
import { Reveal } from "@/components/reveal";
import { Note, PageHeader, Pager, Person, Status, Table, Tabs, Toolbar } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { label } from "@/lib/format";
import { listParams } from "@/lib/list";
import { must, pageRows } from "@/lib/query";

const STATUSES = ["in_review", "pending", "verified", "rejected"] as const;

export default async function VerificationsPage({ searchParams }: PageProps<"/verifications">) {
  const { db, t, f, lang } = await requireAdmin();
  const V = t.verifications, allowed = getDictionary(lang).identity.permissions;
  const p = await listParams(searchParams, STATUSES);
  const r = await db.from("creators")
    .select("id, profile_id, handle, verification_status, id_document_verified_at, created_at, profiles(display_name), identity_verifications(liveness_confidence, raw_result, created_at)", { count: "exact" })
    .eq("verification_status", p.status).order("created_at").order("created_at", { referencedTable: "identity_verifications", ascending: false }).range(p.from, p.to);
  const waiting = must(await db.from("publish_requests").select("id, legal_name, permissions, created_at, creators(profile_id, handle, profiles(display_name))").eq("status", "pending").order("created_at"));
  const why = (raw: unknown) => (raw && typeof raw === "object" && "reason" in raw && raw.reason ? label(t.terms, String(raw.reason)) : "—");
  return (
    <>
      <PageHeader title={t.verifications.title} subtitle={t.verifications.subtitle} />
      <section className="mb-8">
        <h2 className="font-bold">{V.publishTitle}</h2>
        <p className="mb-3 mt-0.5 text-sm text-ink-soft">{V.publishSubtitle}</p>
        {waiting.length === 0 ? <p className="rounded-2xl bg-white px-5 py-4 text-ink-soft">{V.publishEmpty}</p> : (
          <ul className="grid gap-3">
            {waiting.map((q) => (
              <li key={q.id} id={`request-${q.id}`} className="grid scroll-mt-28 gap-4 rounded-2xl bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <Person href={`/users/${q.creators?.profile_id}`} name={q.creators?.profiles?.display_name ?? "—"} sub={`@${q.creators?.handle}`} />
                  <div><p className="text-sm text-ink-soft">{V.legalName}</p><p className="font-semibold">{q.legal_name}</p></div>
                  <p className="text-sm text-ink-soft">{f.dateTime(q.created_at)}</p>
                </div>
                <div className="flex flex-wrap gap-6">
                  <div><p className="mb-1.5 text-sm text-ink-soft">{V.idDocument}</p><Reveal label={t.common.view} action={openFile.bind(null, "id_document", q.id)} /></div>
                  <div><p className="mb-1.5 text-sm text-ink-soft">{V.authorization}</p><Reveal label={t.common.view} action={openFile.bind(null, "authorization_document", q.id)} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-ink-soft">{V.allows}</p>
                    <p>{CREATOR_PERMISSIONS.filter((k) => (q.permissions as Partial<Record<CreatorPermission, boolean>>)[k]).map((k) => allowed[k].title).join(" · ")}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ActionButton small tone="primary" label={V.approve} body={V.approveBody} action={reviewPublish.bind(null, q.id, "approve")} />
                  <ActionButton small tone="danger" label={V.publishReject} body={V.publishRejectBody} action={reviewPublish.bind(null, q.id, "reject")} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Toolbar><Tabs path="/verifications" current={p.status} options={STATUSES.map((s) => ({ value: s, label: t.status[s] }))} /></Toolbar>
      {p.status === "in_review" && <Note>{t.verifications.noApprove}</Note>}
      <Table caption={t.verifications.title} rows={pageRows(r, p, "/verifications")} filtered cols={[
        { head: t.cols.creator, cell: (x) => <Person href={`/users/${x.profile_id}`} name={x.profiles?.display_name ?? "—"} sub={`@${x.handle}`} /> },
        { head: t.cols.attempts, right: true, cell: (x) => x.identity_verifications.length },
        { head: t.verifications.confidence, right: true, cell: (x) => { const c = x.identity_verifications[0]?.liveness_confidence; return c == null ? "—" : `${Math.round(Number(c))}%`; } },
        { head: t.cols.reason, cell: (x) => why(x.identity_verifications[0]?.raw_result) },
        { head: t.cols.when, cell: (x) => <span className="whitespace-nowrap">{f.dateTime(x.identity_verifications[0]?.created_at ?? x.created_at)}</span> },
        { head: t.cols.status, cell: (x) => <Status value={x.verification_status} /> },
        { head: "", right: true, cell: (x) => <VerificationActions id={x.id} status={x.verification_status} t={t} /> },
      ]} />
      <Pager path="/verifications" page={p.page} total={r.count ?? 0} params={{ status: p.status }} />
    </>
  );
}

function VerificationActions({ id, status, t }: { id: string; status: string; t: Awaited<ReturnType<typeof requireAdmin>>["t"] }) {
  const V = t.verifications;
  return (
    <span className="inline-flex gap-2">
      {(status === "in_review" || status === "rejected") && <ActionButton small label={V.retry} body={V.retryBody} action={reviewVerification.bind(null, id, "retry")} />}
      {status !== "rejected" && <ActionButton small tone="danger" label={V.reject} body={V.rejectBody} action={reviewVerification.bind(null, id, "reject")} />}
    </span>
  );
}
