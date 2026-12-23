import { fmt } from "@twinme/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { openFile, pauseAi, resumeAi, reviewVerification, setSuspended } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { AuditTable } from "@/components/audit-table";
import { Reveal } from "@/components/reveal";
import { Card, Facts, PageHeader, Status, Table, TextLink } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { label } from "@/lib/format";
import { isUuid, must } from "@/lib/query";

export default async function UserPage({ params }: PageProps<"/users/[id]">) {
  const { id } = await params;
  const { db, t, f } = await requireAdmin();
  if (!isUuid(id)) notFound();
  const [found] = must(await db.rpc("admin_list_users", { p_role: null as never, p_id: id }));
  if (!found) notFound();
  const u = found;
  const U = t.users, V = t.verifications;
  const subjects = [u.id, u.creator_id, u.twin_id].filter((x): x is string => Boolean(x));
  const [reports, history, credits, creator, waiting] = await Promise.all([
    db.from("reports").select("id, reason, status, created_at").in("subject_id", subjects).order("created_at", { ascending: false }).limit(20),
    db.from("audit_log").select("*").like("action", "admin.%").in("target_id", subjects).order("id", { ascending: false }).limit(20),
    u.role === "fan" ? db.from("credit_balances").select("balance").eq("fan_id", id).maybeSingle() : null,
    u.creator_id ? db.from("creators").select("bio, id_document_verified_at, reference_face_s3_key, twins(id, status, admin_hold_at, languages, topics_to_avoid, published_at), identity_verifications(id, liveness_confidence, result, raw_result, created_at), creator_assets(id, kind, status, face_match_similarity, speaker_match_score, created_at), identity_builds(system, status, source_ids, started_at, finished_at)").eq("id", u.creator_id).maybeSingle() : null,
    u.creator_id ? db.from("publish_requests").select("id").eq("creator_id", u.creator_id).eq("status", "pending").maybeSingle() : null,
  ]);
  const c = creator ? must(creator) : null;
  const ai = c?.twins;
  if (waiting?.error) throw new Error(waiting.error.message);
  const request = waiting?.data; // null: nothing to review
  const scans = [...(c?.identity_verifications ?? [])].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
  const raw = (v: unknown) => (v && typeof v === "object" ? (v as { reason?: string | null; poses?: string[] }) : {});

  return (
    <>
      <PageHeader title={u.display_name} subtitle={`${label(t.terms, u.role)} · ${u.email}`}>
        {request && <Link href={`/verifications#request-${request.id}`} className="inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 font-semibold text-white hover:bg-ink/85">{V.reviewRequest}</Link>}
        {u.role !== "admin" && (u.is_suspended
          ? <ActionButton label={U.unsuspend} body={U.unsuspendBody} tone="primary" action={setSuspended.bind(null, id, false)} />
          : <ActionButton label={U.suspend} body={U.suspendBody} tone="danger" action={setSuspended.bind(null, id, true)} />)}
      </PageHeader>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card title={U.account}>
          <Facts items={[
            [t.cols.status, <Status key="s" value={u.is_suspended ? "suspended" : "active"} />],
            [t.cols.joined, f.dateTime(u.created_at)],
            [t.cols.lastSignIn, f.dateTime(u.last_sign_in_at)],
            [U.dob, f.day(u.date_of_birth)],
            [U.language, { ko: "한국어", vi: "Tiếng Việt" }[u.locale ?? ""] ?? "English"],
            [U.timezone, u.timezone],
            ...(u.role === "fan" ? ([[U.ageChecked, f.date(u.age_verified_at)], [U.credits, f.number(credits?.data?.balance)]] as [string, string][]) : []),
            ...(c ? ([[U.handle, `@${u.handle}`]] as [string, string][]) : []),
          ]} />
          {u.role === "creator" && !c && <p className="mt-4 text-sm text-ink-soft">{U.noProfile}</p>}
        </Card>

        {c && ai && (
          <Card title={t.cols.ai}>
            <Facts items={[
              [t.cols.status, <span key="s" className="inline-flex flex-wrap gap-2"><Status value={ai.status} />{ai.admin_hold_at && <Status value="held" />}</span>],
              [t.cols.languages, (ai.languages ?? []).join(", ").toUpperCase() || "—"],
              [t.ais.avoid, (ai.topics_to_avoid ?? []).join(", ") || "—"],
              [t.cols.published, f.date(ai.published_at)],
            ]} />
            <div className="mt-5">
              {ai.admin_hold_at ? <ActionButton small label={t.ais.resume} body={t.ais.resumeBody} action={resumeAi.bind(null, ai.id)} />
                : <ActionButton small tone="danger" label={t.ais.pause} body={t.ais.pauseBody} action={pauseAi.bind(null, ai.id)} />}
            </div>
          </Card>
        )}

        {c && (
          <Card title={U.verification}>
            <Facts items={[
              [U.faceScan, <Status key="f" value={u.verification_status} />],
              [t.cols.idCheck, c.id_document_verified_at ? `${V.idDone} · ${f.date(c.id_document_verified_at)}` : V.idMissing],
              ...(c.reference_face_s3_key ? ([[U.reference, <Reveal key="r" label={t.common.view} action={openFile.bind(null, "reference_face", u.creator_id)} />]] as [string, React.ReactNode][]) : []),
            ]} />
            <div className="mt-5 flex flex-wrap gap-2">
              {(u.verification_status === "in_review" || u.verification_status === "rejected") && <ActionButton small label={V.retry} body={V.retryBody} action={reviewVerification.bind(null, u.creator_id, "retry")} />}
              {u.verification_status !== "rejected" && <ActionButton small tone="danger" label={V.reject} body={V.rejectBody} action={reviewVerification.bind(null, u.creator_id, "reject")} />}
            </div>
            {scans.length > 0 && (
              <>
                <h3 className="mb-1 mt-6 text-sm font-semibold text-ink-soft">{V.history}</h3>
                <ul>
                  {scans.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line py-2.5 text-sm">
                      <Status value={s.result} />
                      <span className="tabular-nums">{s.liveness_confidence == null ? "—" : `${Math.round(Number(s.liveness_confidence))}%`}</span>
                      <span className="text-ink-soft">{V.poses} {raw(s.raw_result).poses?.length ?? 0}/4</span>
                      {raw(s.raw_result).reason && <span>{label(t.terms, raw(s.raw_result).reason)}</span>}
                      <span className="ml-auto text-ink-soft">{f.dateTime(s.created_at)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
        )}

        {c && (
          <Card title={V.identityTitle}>
            <Facts items={(["personality", "appearance", "voice"] as const).map((system): [string, React.ReactNode] => {
              const mine = c.identity_builds.filter((b) => b.system === system).sort((a, b) => b.started_at.localeCompare(a.started_at));
              const b = mine.find((x) => x.status === "ready") ?? mine[0];
              return [V.systems[system], b ? <span key={system} className="inline-flex flex-wrap items-center gap-2"><Status value={b.status} />{fmt(V.materials, { n: b.source_ids.length })} · {f.date(b.finished_at ?? b.started_at)}</span> : V.notBuilt];
            })} />
          </Card>
        )}

        <Card title={U.reportsAbout}>
          {must(reports).length === 0 ? <p className="text-ink-soft">{t.common.none}</p> : (
            <ul>
              {must(reports).map((r) => (
                <li key={r.id} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0">
                  <TextLink to={`/reports/${r.id}`}>{label(t.terms, r.reason)}</TextLink><Status value={r.status} />
                  <span className="ml-auto text-sm text-ink-soft">{f.date(r.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {c && c.creator_assets.length > 0 && (
        <section className="mt-8">
          <h2 className="font-bold">{U.assets}</h2>
          <p className="mb-3 mt-0.5 text-sm text-ink-soft">{U.assetsNote}</p>
          <Table caption={U.assets} rows={c.creator_assets} cols={[
            { head: t.cols.kind, cell: (a) => label(t.terms, a.kind) },
            { head: t.cols.status, cell: (a) => <Status value={a.status} /> },
            { head: t.cols.match, right: true, cell: (a) => { const m = a.face_match_similarity ?? a.speaker_match_score; return m == null ? "—" : `${Math.round(Number(m))}%`; } },
            { head: t.cols.when, cell: (a) => f.dateTime(a.created_at) },
            { head: t.cols.file, cell: (a) => <Reveal label={t.common.view} action={openFile.bind(null, "creator_asset", a.id)} /> },
          ]} />
        </section>
      )}
      <h2 className="mb-3 mt-8 font-bold">{U.history}</h2>
      <AuditTable rows={must(history)} />
    </>
  );
}
