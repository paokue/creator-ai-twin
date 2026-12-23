"use client";
import {
  CONSENT_VERSIONS,
  CREATOR_PERMISSIONS,
  type CreatorPermission,
  MAX_TRAINING_PHOTOS,
  MIN_TRAINING_PHOTOS,
  PHOTO_TYPES,
  VOICE_SCRIPT_MAX_SECONDS,
  VOICE_SCRIPT_MIN_SECONDS,
  fmt,
  type LivenessPose,
} from "@twinme/shared";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { inputClass, labelClass } from "@/components/consent-checkbox";
import { useI18n } from "@/components/i18n-provider";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { ApiError, api, uploadSigned, useRecorder } from "./client";
import { FaceScan, type ScanFrames } from "./face-scan";

export type Onboarding = {
  step: "fan_account" | "apply" | "identity" | "review" | "rejected" | "consent" | "photos" | "voice" | "done";
  creator: { id: string; handle: string; verificationStatus: string } | null;
  verification?: { attemptsLeft: number; lastReason: string | null };
  consents?: { likeness: boolean; voice: boolean };
  permissions?: Record<CreatorPermission, boolean>;
  photos?: { id: string; status: "pending" | "accepted" | "rejected"; reason: string | null; url: string | null }[];
  voice?: { livePhraseOk: boolean; scriptSeconds: number };
};

type Upload = { bucket: string; path: string; token: string };

export const primary =
  "bg-sunrise rounded-full px-6 py-3.5 font-bold text-white shadow-lg shadow-coral/20 transition hover:scale-[1.01] disabled:opacity-50 disabled:hover:scale-100";
export const secondary = "rounded-full bg-sand px-5 py-3 text-sm font-semibold text-ink transition hover:bg-line disabled:opacity-50";
export const panel = "rounded-3xl bg-white p-6 sm:p-8";

export function Alert({ children, tone = "error" }: { children: React.ReactNode; tone?: "error" | "ok" }) {
  return (
    <p role="alert" className={`rounded-xl px-4 py-3 text-sm ${tone === "error" ? "bg-coral/10 text-coral" : "bg-mint/10 text-mint"}`}>
      {children}
    </p>
  );
}

export function StepHeader({ title, body }: { title: string; body: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
      <p className="mt-1.5 text-ink-soft">{body}</p>
    </div>
  );
}

// ---------------------------------------------------------------- 1. profile

export function ApplyStep({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const T = t.onboarding.apply;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const handle = String(f.get("handle")).trim().toLowerCase();
    if (!/^[a-z0-9_]{3,30}$/.test(handle)) return setError(T.invalid);
    setBusy(true);
    setError(null);
    try {
      await api("/api/creator/apply", { method: "POST", body: JSON.stringify({ handle, bio: String(f.get("bio") || "") || undefined }) });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError && err.code === "handle_taken" ? T.taken : t.auth.errors.generic);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={`${panel} flex flex-col gap-5`}>
      <StepHeader title={T.title} body={T.body} />
      <label className={labelClass}>
        {T.handle}
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 mt-[3px] -translate-y-1/2 text-ink-soft">@</span>
          <input name="handle" required autoComplete="off" placeholder="mina" className={`${inputClass} pl-9`} />
        </div>
        <span className="mt-1.5 block text-xs font-normal text-ink-soft">{T.handleHint}</span>
      </label>
      <label className={labelClass}>
        {T.bio}
        <textarea name="bio" rows={3} maxLength={500} placeholder={T.bioPh} className={`${inputClass} resize-none`} />
      </label>
      {error && <Alert>{error}</Alert>}
      <button disabled={busy} className={`${primary} self-start`}>
        {busy ? t.common.busy : T.cta}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------- 2. identity

export function IdentityStep({ state, onDone }: { state: Onboarding; onDone: () => void }) {
  const { t } = useI18n();
  const T = t.onboarding.identity;
  const [scanning, setScanning] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState(state.verification?.attemptsLeft ?? 3);
  const lastReason = state.verification?.lastReason as keyof typeof T.reasons | null;

  async function verify(frames: ScanFrames) {
    setScanning(false);
    setChecking(true);
    setError(null);
    try {
      const session = await api<{ sessionId: string; bucket: string; uploads: { pose: LivenessPose; path: string; token: string }[] }>(
        "/api/creator/verification/liveness-session",
        { method: "POST" },
      );
      await Promise.all(session.uploads.map((u) => uploadSigned(session.bucket, u.path, u.token, frames[u.pose], "image/jpeg")));
      const res = await api<{ result: string; reason: keyof typeof T.reasons; attemptsLeft: number }>(
        "/api/creator/verification/complete",
        { method: "POST", body: JSON.stringify({ sessionId: session.sessionId }) },
      );
      setAttemptsLeft(res.attemptsLeft);
      if (res.result === "passed" || res.result === "manual_review" || res.reason === "under_age") return onDone();
      setError(T.reasons[res.reason] ?? t.auth.errors.generic);
    } catch {
      setError(t.onboarding.uploadFailed);
    } finally {
      setChecking(false);
    }
  }

  const shownError = error ?? (lastReason ? (T.reasons[lastReason] ?? t.auth.errors.generic) : null);

  return (
    <div className={`${panel} flex flex-col gap-6`}>
      <StepHeader title={T.title} body={T.body} />

      <div className="flex flex-col items-center gap-5 rounded-2xl bg-cream p-6 sm:flex-row sm:items-center">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-[3px] border-coral/25 bg-white text-4xl" aria-hidden>
          ◎
        </div>
        <ul className="space-y-2 text-sm">
          {T.tips.map((tip) => (
            <li key={tip} className="flex items-center gap-2">
              <span className="text-mint">✓</span>
              {tip}
            </li>
          ))}
        </ul>
      </div>

      {shownError && !checking && <Alert>{shownError}</Alert>}

      <div className="flex flex-wrap items-center gap-4">
        <button type="button" disabled={checking} onClick={() => setScanning(true)} className={primary}>
          {checking ? T.checking : shownError ? T.retry : T.start}
        </button>
        <span className="text-sm text-ink-soft">{fmt(T.attemptsLeft, { n: attemptsLeft })}</span>
      </div>
      <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-soft">
        <span aria-hidden>🔒</span>
        {T.privacy}
      </p>

      {scanning && <FaceScan onCancel={() => setScanning(false)} onDone={verify} />}
    </div>
  );
}

export function NoticeStep({ kind }: { kind: "review" | "rejected" | "fanAccount" }) {
  const { t, lp } = useI18n();
  const router = useRouter();
  const T = t.onboarding[kind];
  return (
    <div className={`${panel} text-center`}>
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sand text-2xl">
        {kind === "review" ? "⏳" : kind === "fanAccount" ? "👤" : "✋"}
      </div>
      <h2 className="text-2xl font-bold">{T.title}</h2>
      <p className="mx-auto mt-2 max-w-md text-ink-soft">{T.body}</p>
      {kind === "fanAccount" && (
        <button type="button" className={`${primary} mt-6`} onClick={async () => { await supabaseBrowser().auth.signOut(); router.replace(lp("/signup")); }}>
          {t.onboarding.fanAccount.cta}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 3. consent

function ConsentBox({ checked, onChange, text }: { checked: boolean; onChange: (v: boolean) => void; text: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-cream p-5 text-sm leading-relaxed transition has-[:checked]:bg-coral/5">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 border-[#c9bcae] text-xs font-extrabold text-transparent peer-checked:border-coral peer-checked:bg-coral peer-checked:text-white peer-focus-visible:ring-4 peer-focus-visible:ring-coral/20"
      >
        ✓
      </span>
      <span>{text}</span>
    </label>
  );
}

/** Every permission on its own (nothing is ticked in advance). Only keeping the materials is needed to go on. */
export function ConsentStep({ state, onDone }: { state: Onboarding; onDone: () => void }) {
  const { t } = useI18n();
  const T = t.identity;
  const [allowed, setAllowed] = useState<Partial<Record<CreatorPermission, boolean>>>(state.permissions ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!allowed.training_storage) return setError(T.consentRequired);
    setBusy(true);
    try {
      for (const type of CREATOR_PERMISSIONS) {
        await api("/api/me/consents", { method: "POST", body: JSON.stringify({ type, version: CONSENT_VERSIONS[type], granted: Boolean(allowed[type]) }) });
      }
      onDone();
    } catch {
      setError(t.auth.errors.generic);
      setBusy(false);
    }
  }

  return (
    <div className={`${panel} flex flex-col gap-4`}>
      <StepHeader title={T.consentTitle} body={T.consentBody} />
      {CREATOR_PERMISSIONS.map((x) => (
        <ConsentBox key={x} checked={Boolean(allowed[x])} onChange={(v) => setAllowed((now) => ({ ...now, [x]: v }))}
          text={<><b>{T.permissions[x].title}</b>{x === "training_storage" && <span className="text-danger"> *</span>}<br />{T.permissions[x].body}</>} />
      ))}
      {error && <Alert>{error}</Alert>}
      <button type="button" disabled={busy} onClick={submit} className={`${primary} mt-2 self-start`}>
        {busy ? t.common.busy : t.common.continue}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- 4. photos

type LocalPhoto = { key: string; url: string; status: "uploading" | "pending" | "accepted" | "rejected"; reason?: string };

export function PhotosStep({ state, onChange, onDone }: { state: Onboarding; onChange: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const T = t.onboarding.photos;
  const [local, setLocal] = useState<LocalPhoto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const server = state.photos ?? [];
  const accepted = server.filter((p) => p.status === "accepted").length;
  const kept = server.filter((p) => p.status !== "rejected").length;

  async function uploadOne(file: File) {
    const key = crypto.randomUUID();
    setLocal((l) => [...l, { key, url: URL.createObjectURL(file), status: "uploading" }]);
    const set = (patch: Partial<LocalPhoto>) => setLocal((l) => l.map((p) => (p.key === key ? { ...p, ...patch } : p)));
    try {
      const up = await api<Upload & { assetId: string }>("/api/creator/assets/upload-url", {
        method: "POST",
        body: JSON.stringify({ kind: "photo", contentType: file.type, fileName: file.name }),
      });
      await uploadSigned(up.bucket, up.path, up.token, file, file.type);
      set({ status: "pending" });
      const res = await api<{ status: "accepted" | "rejected"; reason: string }>(`/api/creator/assets/${up.assetId}/finalize`, {
        method: "POST",
        body: "{}",
      });
      set({ status: res.status, reason: res.reason });
    } catch (err) {
      setLocal((l) => l.filter((p) => p.key !== key));
      setError(err instanceof ApiError && err.code === "photo_limit" ? fmt(T.limit, { max: MAX_TRAINING_PHOTOS }) : t.onboarding.uploadFailed);
    }
  }

  async function addFiles(files: FileList | File[]) {
    setError(null);
    const list = Array.from(files).filter((f) => (PHOTO_TYPES as readonly string[]).includes(f.type) && f.size <= 15 * 1024 * 1024);
    const room = MAX_TRAINING_PHOTOS - kept - local.filter((p) => p.status !== "rejected").length;
    const batch = list.slice(0, Math.max(0, room));
    if (list.length > batch.length) setError(fmt(T.limit, { max: MAX_TRAINING_PHOTOS }));
    // Three at a time keeps the face checks quick without flooding the server.
    for (let i = 0; i < batch.length; i += 3) await Promise.all(batch.slice(i, i + 3).map(uploadOne));
    setLocal((l) => l.filter((p) => p.status === "rejected"));
    onChange();
  }

  async function remove(id: string) {
    await api(`/api/creator/assets/${id}`, { method: "DELETE" }).catch(() => {});
    onChange();
  }

  const reasonText = (r?: string | null) => (r && r in T.reasons ? T.reasons[r as keyof typeof T.reasons] : "");
  const pct = Math.min(100, (accepted / MIN_TRAINING_PHOTOS) * 100);

  return (
    <div className={`${panel} flex flex-col gap-6`}>
      <StepHeader title={T.title} body={fmt(T.body, { min: MIN_TRAINING_PHOTOS, max: MAX_TRAINING_PHOTOS })} />

      <div>
        <div className="mb-2 flex justify-between text-sm">
          <span className="font-semibold">{fmt(T.progress, { n: accepted, min: MIN_TRAINING_PHOTOS })}</span>
          <span className="text-ink-soft">{accepted}/{MAX_TRAINING_PHOTOS}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-sand">
          <div className="bg-sunrise h-full rounded-full transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          addFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center transition ${
          drag ? "border-coral bg-coral/5" : "border-line bg-cream hover:border-coral/50"
        }`}>
        <span className="text-3xl" aria-hidden>
          📷
        </span>
        <span className="font-semibold">{T.drop}</span>
        <span className="text-xs text-ink-soft">{T.dropHint}</span>
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/heic"
          className="sr-only"
          onChange={(e) => e.target.files && addFiles(e.target.files)}
        />
      </label>

      {error && <Alert>{error}</Alert>}

      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {server
          .filter((p) => p.status !== "rejected" && p.url)
          .map((p) => (
            <figure key={p.id} className="group relative aspect-[3/4] overflow-hidden rounded-xl bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url!} alt="" className="h-full w-full object-cover" />
              <span className="absolute left-1.5 top-1.5 rounded-full bg-mint px-2 py-0.5 text-[10px] font-bold text-white">
                ✓ {T.status.accepted}
              </span>
              <button
                type="button"
                onClick={() => remove(p.id)}
                className="absolute bottom-1.5 right-1.5 rounded-full bg-ink/70 px-2 py-1 text-[10px] font-semibold text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100">
                {T.remove}
              </button>
            </figure>
          ))}
        {local.map((p) => (
          <figure key={p.key} className="relative aspect-[3/4] overflow-hidden rounded-xl bg-sand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.url} alt="" className={`h-full w-full object-cover ${p.status === "rejected" ? "opacity-40 grayscale" : ""}`} />
            {p.status === "rejected" ? (
              <figcaption className="absolute inset-x-1.5 bottom-1.5 rounded-lg bg-coral px-2 py-1 text-[10px] font-semibold leading-tight text-white">
                {T.status.rejected} · {reasonText(p.reason)}
              </figcaption>
            ) : (
              <span className="absolute inset-0 flex items-center justify-center bg-ink/30 text-xs font-semibold text-white">
                {T.status.pending}
              </span>
            )}
          </figure>
        ))}
      </div>

      <div className="rounded-2xl bg-cream p-5">
        <p className="text-sm font-bold">{T.tipsTitle}</p>
        <ul className="mt-2 space-y-1 text-sm text-ink-soft">
          {T.tips.map((tip) => (
            <li key={tip}>• {tip}</li>
          ))}
        </ul>
      </div>

      <button type="button" disabled={accepted < MIN_TRAINING_PHOTOS} onClick={onDone} className={`${primary} self-start`}>
        {T.continue}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- 5. voice

function RecorderControls({
  rec,
  busy,
  onSubmit,
  onMicError,
  minSeconds,
}: {
  rec: ReturnType<typeof useRecorder>;
  busy: boolean;
  onSubmit: () => void;
  onMicError: () => void;
  minSeconds?: number;
}) {
  const { t } = useI18n();
  const T = t.onboarding.voice;
  return (
    <div className="flex flex-wrap items-center gap-3">
      {rec.state === "recording" ? (
        <button type="button" onClick={rec.stop} className="flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-bold text-white">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-coral" /> {T.stop} · {fmt(T.recording, { s: rec.seconds })}
        </button>
      ) : rec.state === "recorded" && rec.result ? (
        <>
          <audio controls src={rec.result.url} className="h-10" />
          <button type="button" onClick={rec.reset} className={secondary}>
            {T.redo}
          </button>
          <button
            type="button"
            disabled={busy || (minSeconds !== undefined && rec.result.seconds < minSeconds)}
            onClick={onSubmit}
            className={primary}>
            {busy ? t.common.busy : T.submit}
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => rec.start().catch(onMicError)}
          className="flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-bold text-white">
          <span className="h-2.5 w-2.5 rounded-full bg-coral" /> {T.record}
        </button>
      )}
      {minSeconds !== undefined && rec.state !== "idle" && (
        <span className="text-sm text-ink-soft">
          {fmt(T.scriptProgress, { n: rec.state === "recording" ? rec.seconds : (rec.result?.seconds ?? 0), min: minSeconds })}
        </span>
      )}
    </div>
  );
}

export function VoiceStep({ state, onDone }: { state: Onboarding; onDone: () => void }) {
  const { lang, t } = useI18n();
  const T = t.onboarding.voice;
  const [liveOk, setLiveOk] = useState(state.voice?.livePhraseOk ?? false);
  const [scriptOk, setScriptOk] = useState((state.voice?.scriptSeconds ?? 0) >= VOICE_SCRIPT_MIN_SECONDS);
  const [phrase, setPhrase] = useState<{ challengeId: string; phrase: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const live = useRecorder();
  const script = useRecorder();
  const fetched = useRef(false);

  async function newPhrase() {
    live.reset();
    setError(null);
    setPhrase(await api(`/api/creator/voice/live-phrase?locale=${lang}`));
  }
  useEffect(() => {
    if (!liveOk && !fetched.current) {
      fetched.current = true;
      newPhrase().catch(() => setError(t.auth.errors.generic));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reason = (r: string) =>
    fmt(T.reasons[r as keyof typeof T.reasons] ?? t.auth.errors.generic, { min: VOICE_SCRIPT_MIN_SECONDS, max: VOICE_SCRIPT_MAX_SECONDS });

  async function submit(kind: "voice_live_phrase" | "voice_sample") {
    const rec = kind === "voice_live_phrase" ? live : script;
    if (!rec.result) return;
    setBusy(true);
    setError(null);
    try {
      const up = await api<Upload & { assetId: string }>("/api/creator/assets/upload-url", {
        method: "POST",
        body: JSON.stringify({ kind, contentType: rec.result.contentType, challengeId: kind === "voice_live_phrase" ? phrase?.challengeId : undefined }),
      });
      await uploadSigned(up.bucket, up.path, up.token, rec.result.blob, rec.result.contentType);
      const res = await api<{ status: string; reason: string }>(`/api/creator/assets/${up.assetId}/finalize`, {
        method: "POST",
        body: JSON.stringify({ durationSeconds: Math.max(1, rec.result.seconds) }),
      });
      if (res.status === "accepted") {
        if (kind === "voice_live_phrase") setLiveOk(true);
        else setScriptOk(true);
      } else {
        setError(reason(res.reason));
        if (kind === "voice_live_phrase") await newPhrase();
        else rec.reset();
      }
    } catch {
      setError(t.onboarding.uploadFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`${panel} flex flex-col gap-6`}>
      <StepHeader title={T.title} body={T.body} />

      {/* live phrase */}
      <section className="flex flex-col gap-4 rounded-2xl bg-cream p-5">
        <div className="flex items-center gap-2 text-sm font-bold">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-xs text-white">1</span>
          {T.liveTitle}
        </div>
        {liveOk ? (
          <p className="text-sm font-semibold text-mint">✓ {T.liveOk}</p>
        ) : (
          <>
            <p className="text-sm text-ink-soft">{T.liveBody}</p>
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-5">
              <p className="flex-1 text-xl font-bold leading-snug">“{phrase?.phrase ?? "…"}”</p>
              <button type="button" onClick={() => newPhrase()} className="text-sm font-semibold text-coral hover:underline">
                ↻ {T.newPhrase}
              </button>
            </div>
            <RecorderControls rec={live} busy={busy} onSubmit={() => submit("voice_live_phrase")} onMicError={() => setError(T.micError)} />
          </>
        )}
      </section>

      {/* script */}
      <section className={`flex flex-col gap-4 rounded-2xl bg-cream p-5 ${liveOk ? "" : "pointer-events-none opacity-50"}`}>
        <div className="flex items-center gap-2 text-sm font-bold">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-xs text-white">2</span>
          {T.scriptTitle}
        </div>
        {scriptOk ? (
          <p className="text-sm font-semibold text-mint">✓ {T.scriptOk}</p>
        ) : (
          <>
            <p className="text-sm text-ink-soft">{fmt(T.scriptBody, { min: VOICE_SCRIPT_MIN_SECONDS, max: VOICE_SCRIPT_MAX_SECONDS })}</p>
            <ol className="space-y-2 rounded-2xl bg-white p-5 text-[15px] leading-relaxed">
              {T.script.map((line, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-5 shrink-0 text-right text-ink-soft">{i + 1}</span>
                  {line}
                </li>
              ))}
            </ol>
            <RecorderControls
              rec={script}
              busy={busy}
              onSubmit={() => submit("voice_sample")}
              onMicError={() => setError(T.micError)}
              minSeconds={VOICE_SCRIPT_MIN_SECONDS}
            />
          </>
        )}
      </section>

      {error && <Alert>{error}</Alert>}

      <button type="button" disabled={!liveOk || !scriptOk} onClick={onDone} className={`${primary} self-start`}>
        {T.finish}
      </button>
    </div>
  );
}
