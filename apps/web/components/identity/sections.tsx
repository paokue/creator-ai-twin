"use client";
import {
  CONSENT_VERSIONS, CREATOR_CATEGORIES, CREATOR_PERMISSIONS, IDENTITY_SYSTEMS, MATERIAL_KINDS, MIN_OWN_WORDS, PHOTO_TYPES, SUPPORTED_LOCALES, fmt,
  type CreatorPermission, type IdentitySystem, type MaterialKind,
} from "@twinme/shared";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { inputClass, labelClass } from "@/components/consent-checkbox";
import { useI18n } from "@/components/i18n-provider";
import { ApiError, api, uploadSigned } from "@/components/onboarding/client";
import { Alert, panel, primary, secondary } from "@/components/onboarding/steps";
import { identityApi, useIdentityError, type IdentityState, type SectionProps } from "./state";

type Material = IdentityState["materials"][number];
const STATE_COLOR = { none: "text-ink-soft", processing: "text-[#8a5a00]", ready: "text-[#1d8a60]", failed: "text-danger" };

function Section({ title, body, children }: { title: string; body?: string; children: ReactNode }) {
  return (
    <section className={`${panel} flex flex-col gap-5`}>
      <div>
        <h2 className="text-xl font-bold tracking-tight">{title}</h2>
        {body && <p className="mt-1 text-sm leading-relaxed text-ink-soft">{body}</p>}
      </div>
      {children}
    </section>
  );
}

function Chip({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${on ? "bg-ink text-white" : "bg-sand text-ink hover:bg-line"}`}>
      {label}
    </button>
  );
}

const Star = () => <span className="text-danger" aria-hidden> *</span>;

/** Asks first. An error keeps the dialog open. */
function ConfirmDialog({ title, body, action, onConfirm, onClose }: { title: string; body: string; action: string; onConfirm: () => Promise<void>; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => ref.current?.showModal(), []);
  async function run() {
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm();
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="confirm-title" className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl bg-white p-6 text-center text-ink backdrop:bg-ink/45">
      <h2 id="confirm-title" className="text-xl font-bold">{title}</h2>
      <p className="mt-2 break-words text-sm leading-relaxed text-ink-soft">{body}</p>
      {failed && <p role="alert" className="mt-3 text-sm text-danger">{t.identity.errors.other}</p>}
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={onClose} className={`${secondary} flex-1`}>{t.common.cancel}</button>
        <button type="button" disabled={busy} onClick={run} className="flex-1 rounded-full bg-danger px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? t.common.busy : action}
        </button>
      </div>
    </dialog>
  );
}

// ---------------------------------------------------------------- what is built

export function Systems({ state, set, only = IDENTITY_SYSTEMS, title, body }: SectionProps & { only?: readonly IdentitySystem[]; title?: string; body?: string }) {
  const { lang, t } = useI18n();
  const T = t.identity;
  const say = useIdentityError();
  const [busy, setBusy] = useState<IdentitySystem>();
  const [error, setError] = useState<{ system: IdentitySystem; text: string }>();

  async function build(system: IdentitySystem) {
    setBusy(system);
    setError(undefined);
    try {
      set(await identityApi("/build", "POST", { system }));
    } catch (e) {
      setError({ system, text: say(e) });
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <Section title={title ?? T.systemsTitle} body={body}>
      <ul className="flex flex-col gap-3">
        {only.map((name) => {
          const x = state.systems[name];
          const blocked = !x.allowed
            ? fmt(T.needsPermission, { list: x.needs.map((p) => T.permissions[p].title).join(", ") })
            : !x.connected
              ? T.notConnected
              : x.missing.length
                ? x.missing.map((m) => fmt(T.missing[m as keyof typeof T.missing], { n: MIN_OWN_WORDS })).join(" · ")
                : null;
          const problem = error?.system === name ? error.text : x.state === "failed" && x.error ? say(x.error) : null;
          return (
            <li key={name} className="flex flex-col gap-2 rounded-2xl bg-cream p-5">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{T.systems[name].title}</p>
                  <p className="text-sm text-ink-soft">{T.systems[name].body}</p>
                </div>
                <span role="status" className={`shrink-0 text-sm font-semibold ${STATE_COLOR[x.state]}`}>{T.state[x.state]}</span>
              </div>
              {x.state === "ready" && x.builtAt && <p className="text-sm text-ink-soft">{fmt(T.builtFrom, { n: x.builtFrom, date: new Date(x.builtAt).toLocaleDateString(lang) })}</p>}
              {x.state === "ready" && x.changed && <p className="text-sm text-[#8a5a00]">{T.changed}</p>}
              {problem && <p role="alert" className="text-sm text-danger">{problem}</p>}
              {blocked && x.state !== "processing" && <p className="text-sm text-ink-soft">{blocked}</p>}
              {!blocked && x.state !== "processing" && (x.state !== "ready" || x.changed) && (
                <button type="button" disabled={Boolean(busy)} onClick={() => build(name)} aria-label={`${x.state === "ready" ? T.rebuild : T.build}: ${T.systems[name].title}`}
                  className="mt-1 self-start rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                  {busy === name ? t.common.busy : x.state === "ready" ? T.rebuild : T.build}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

// ---------------------------------------------------------------- materials

export function Materials({ state, set }: SectionProps) {
  const { t } = useI18n();
  const T = t.identity;
  const [editing, setEditing] = useState<Material | "new">();
  const [removing, setRemoving] = useState<Material>();
  const allowed = state.permissions.training_storage.granted;
  return (
    <Section title={T.materialsTitle} body={T.materialsBody}>
      {state.materials.length === 0 && !editing && (
        <p className="rounded-2xl bg-cream p-5 text-sm text-ink-soft">{allowed ? T.materialsEmpty : fmt(T.needsPermission, { list: T.permissions.training_storage.title })}</p>
      )}
      {state.materials.length > 0 && (
        <ul className="divide-y divide-line rounded-2xl bg-cream px-5">
          {state.materials.map((m) => (
            <li key={m.id} className="flex items-start gap-4 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{T.materialKinds[m.kind as MaterialKind]}{m.title && ` · ${m.title}`}</p>
                <p className="mt-0.5 line-clamp-2 break-words text-sm text-ink-soft">{m.content}</p>
              </div>
              <button type="button" onClick={() => setEditing(m)} aria-label={`${T.edit}: ${T.materialKinds[m.kind as MaterialKind]}`} className="text-sm font-semibold hover:underline">{T.edit}</button>
              <button type="button" onClick={() => setRemoving(m)} aria-label={`${T.remove}: ${T.materialKinds[m.kind as MaterialKind]}`} className="text-sm font-semibold text-danger hover:underline">{T.remove}</button>
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <MaterialEditor key={editing === "new" ? "new" : editing.id} material={editing === "new" ? undefined : editing} set={set} onClose={() => setEditing(undefined)}
          first={state.materials.some((m) => m.kind === "own_words") && !state.materials.some((m) => m.kind === "biography") ? "biography" : "own_words"} />
      ) : allowed && (
        <button type="button" onClick={() => setEditing("new")} aria-label={`${T.add}: ${T.materialsTitle}`} className={`${secondary} self-start`}>+ {T.add}</button>
      )}
      {removing && (
        <ConfirmDialog title={T.remove} body={removing.content.slice(0, 140)} action={T.remove} onClose={() => setRemoving(undefined)}
          onConfirm={async () => set(await identityApi(`/materials/${removing.id}`, "DELETE"))} />
      )}
    </Section>
  );
}

function MaterialEditor({ material, first, set, onClose }: { material?: Material; first: MaterialKind; set: SectionProps["set"]; onClose: () => void }) {
  const { t } = useI18n();
  const T = t.identity;
  const say = useIdentityError();
  const [kind, setKind] = useState<MaterialKind>((material?.kind as MaterialKind) ?? first);
  const [title, setTitle] = useState(material?.title ?? "");
  const [content, setContent] = useState(material?.content ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return setError(T.required);
    setBusy(true);
    setError(undefined);
    try {
      set(await (material ? identityApi(`/materials/${material.id}`, "PATCH", { title, content }) : identityApi("/materials", "POST", { kind, title, content })));
      onClose();
    } catch (err) {
      setError(say(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4 rounded-2xl bg-cream p-5">
      {material ? <p className="font-semibold">{T.materialKinds[kind]}</p> : (
        <div className="flex flex-wrap gap-2">
          {MATERIAL_KINDS.map((k) => <Chip key={k} label={T.materialKinds[k]} on={kind === k} onClick={() => setKind(k)} />)}
        </div>
      )}
      <p className="text-sm text-ink-soft">{fmt(T.materialHints[kind], { n: MIN_OWN_WORDS })}</p>
      <label className={labelClass}>
        {T.materialTitle}
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={inputClass} />
      </label>
      <label className={labelClass}>
        {T.materialContent}<Star />
        <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={9} maxLength={20_000} aria-required className={inputClass} />
      </label>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-3">
        <button disabled={busy} className={primary}>{busy ? t.common.busy : T.save}</button>
        <button type="button" onClick={onClose} className={secondary}>{t.common.cancel}</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- permissions

export function Permissions({ state, set, only = CREATOR_PERMISSIONS }: SectionProps & { only?: readonly CreatorPermission[] }) {
  const { lang, t } = useI18n();
  const T = t.identity;
  const [revoking, setRevoking] = useState<CreatorPermission>();
  const [saving, setSaving] = useState<CreatorPermission>();
  const [failed, setFailed] = useState(false);
  const decide = async (type: CreatorPermission, granted: boolean) => {
    await api("/api/me/consents", { method: "POST", body: JSON.stringify({ type, version: CONSENT_VERSIONS[type], granted }) });
    set(await identityApi());
  };
  async function allow(type: CreatorPermission) {
    setSaving(type);
    setFailed(false);
    await decide(type, true).catch(() => setFailed(true));
    setSaving(undefined);
  }
  return (
    <Section title={T.permissionsTitle} body={T.permissionsBody}>
      <ul className="divide-y divide-line rounded-2xl bg-cream px-5">
        {only.map((x) => {
          const p = state.permissions[x];
          const on = p.granted || saving === x;
          return (
            <li key={x} className="flex items-center gap-4 py-4">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold">{T.permissions[x].title}</p>
                <p className="text-ink-soft">{T.permissions[x].body}</p>
                <p className={`mt-1 ${p.granted ? "text-[#1d8a60]" : "text-ink-soft"}`}>{p.granted && p.at ? fmt(T.allowedSince, { date: new Date(p.at).toLocaleDateString(lang) }) : T.notAllowed}</p>
              </div>
              <button type="button" role="switch" aria-checked={on} aria-label={T.permissions[x].title} disabled={Boolean(saving)} onClick={() => (p.granted ? setRevoking(x) : allow(x))}
                className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60 ${on ? "bg-mint" : "bg-[#c9bcae]"}`}>
                <span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition ${on ? "translate-x-5" : ""}`} />
              </button>
            </li>
          );
        })}
      </ul>
      {failed && <Alert>{T.errors.other}</Alert>}
      {revoking && <ConfirmDialog title={T.revokeTitle} body={T.revokeBody[revoking]} action={T.revoke} onClose={() => setRevoking(undefined)} onConfirm={() => decide(revoking, false)} />}
    </Section>
  );
}

// ---------------------------------------------------------------- public profile

/** A smaller JPEG copy: quick to send, and without the location the camera may have saved. */
async function smallJpeg(file: File) {
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) throw new ApiError("not_an_image", "Not a photo", 422);
  const scale = Math.min(1, 1440 / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return { image: canvas.toDataURL("image/jpeg", 0.85).split(",")[1]!, type: "image/jpeg", width: canvas.width, height: canvas.height };
}

/** What fans see on the creator's card. The server checks that it shows only this creator. */
function ProfilePicture({ state, set }: SectionProps) {
  const { t } = useI18n();
  const T = t.identity;
  const say = useIdentityError();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const url = state.profile.avatarUrl;

  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    setError(undefined);
    try {
      await api("/api/me/avatar", { method: "POST", body: JSON.stringify(await smallJpeg(file)) });
      set(await identityApi());
    } catch (e) {
      setError(say(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-5">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- pictures come from storage, whose address differs per environment
          <img src={url} alt={T.profilePhoto} className="h-32 w-[86px] shrink-0 rounded-2xl object-cover" />
        ) : (
          <div aria-hidden className="bg-sunrise flex h-32 w-[86px] shrink-0 items-center justify-center rounded-2xl text-3xl font-bold text-white">{[...state.profile.professionalName][0]?.toUpperCase()}</div>
        )}
        <div className="min-w-0">
          <p className="text-sm font-medium">{T.profilePhoto}<Star /></p>
          <p className="mt-1 text-sm text-ink-soft">{T.profilePhotoHint}</p>
          <label className={`${secondary} mt-3 inline-block cursor-pointer focus-within:ring-4 focus-within:ring-coral/20 ${busy ? "pointer-events-none opacity-60" : ""}`}>
            {busy ? t.common.busy : url ? t.editProfile.changePhoto : t.editProfile.addPhoto}
            <input type="file" accept={PHOTO_TYPES.join(",")} disabled={busy} className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        </div>
      </div>
      {error && <Alert>{error}</Alert>}
    </div>
  );
}

const split = (v: string) => [...new Set(v.split(/[,，、\n]/).map((x) => x.trim().slice(0, 60)).filter(Boolean))].slice(0, 30);

export function Profile({ state, set }: SectionProps) {
  const { lang, t } = useI18n();
  const T = t.identity;
  const p = state.profile;
  const [name, setName] = useState(p.professionalName);
  const [category, setCategory] = useState(p.category);
  const [languages, setLanguages] = useState<string[]>(p.languages.length ? p.languages : [lang]);
  const [approved, setApproved] = useState(p.approvedTopics.join(", "));
  const [avoid, setAvoid] = useState(p.topicsToAvoid.join(", "));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string }>();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !category || !languages.length) return setNote({ ok: false, text: T.required });
    setNote(undefined);
    setBusy(true);
    try {
      set(await identityApi("", "PATCH", { professionalName: name, category, languages, approvedTopics: split(approved), topicsToAvoid: split(avoid) }));
      setNote({ ok: true, text: T.saved });
    } catch {
      setNote({ ok: false, text: T.errors.other });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section title={T.profileTitle}>
      <ProfilePicture state={state} set={set} />
      <form onSubmit={save} className="flex flex-col gap-5">
        <label className={labelClass}>
          {T.professionalName}<Star />
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-required className={inputClass} />
        </label>
        <fieldset>
          <legend className={labelClass}>{T.category}<Star /></legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CREATOR_CATEGORIES.map((c) => <Chip key={c} label={T.categories[c]} on={category === c} onClick={() => setCategory(c)} />)}
          </div>
        </fieldset>
        <fieldset>
          <legend className={labelClass}>{T.languages}<Star /></legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {SUPPORTED_LOCALES.map((l) => (
              <Chip key={l} label={t.language[l]} on={languages.includes(l)} onClick={() => setLanguages((now) => (now.includes(l) ? now.filter((x) => x !== l) : [...now, l]))} />
            ))}
          </div>
        </fieldset>
        <label className={labelClass}>
          {T.approvedTopics}
          <input value={approved} onChange={(e) => setApproved(e.target.value)} placeholder={T.topicsHint} className={inputClass} />
        </label>
        <label className={labelClass}>
          {T.topicsToAvoid}
          <input value={avoid} onChange={(e) => setAvoid(e.target.value)} placeholder={T.topicsHint} className={inputClass} />
        </label>
        {note && <Alert tone={note.ok ? "ok" : "error"}>{note.text}</Alert>}
        <button disabled={busy} className="self-start rounded-full bg-ink px-6 py-3 text-sm font-semibold text-white disabled:opacity-60">{busy ? t.common.busy : T.save}</button>
      </form>
    </Section>
  );
}

// ---------------------------------------------------------------- what was learned

export function Learned({ state }: { state: IdentityState }) {
  const { t } = useI18n();
  const T = t.identity;
  const L = state.learned;
  if (!L || state.systems.personality.state !== "ready") return null;
  return (
    <Section title={T.learnedTitle} body={T.learnedBody}>
      <p className="leading-relaxed">{L.summary}</p>
      <div className="grid gap-5 sm:grid-cols-2">
        {(["traits", "style", "interests", "facts"] as const).map((k) => L[k].length > 0 && (
          <div key={k}>
            <p className="text-sm font-semibold">{T.learned[k]}</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-ink-soft">{L[k].map((p) => <li key={p.point}>{p.point}</li>)}</ul>
          </div>
        ))}
      </div>
      {L.phrases.length > 0 && (
        <div>
          <p className="text-sm font-semibold">{T.learned.phrases}</p>
          <ul className="mt-2 flex flex-wrap gap-2">{L.phrases.map((p) => <li key={p} className="rounded-xl bg-cream px-3 py-2 text-sm">{p}</li>)}</ul>
        </div>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------- private test chat

type Line = { sender: "fan" | "twin"; content: string };

/** The creator talks to their own digital identity before any fan can. Nothing is saved. */
export function TryChat({ state }: { state: IdentityState }) {
  const { lang, t } = useI18n();
  const T = t.identity;
  const say = useIdentityError();
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const thread = useRef<HTMLDivElement>(null);
  useEffect(() => {
    thread.current?.scrollTo({ top: thread.current.scrollHeight, behavior: "smooth" });
  }, [lines, busy]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const content = draft.trim();
    if (!content || busy) return;
    const asked: Line[] = [...lines, { sender: "fan", content }];
    setLines(asked);
    setDraft("");
    setBusy(true);
    setError(undefined);
    try {
      const { parts } = await api<{ parts: string[] }>("/api/creator/identity/try", { method: "POST", body: JSON.stringify({ lang, lines: asked.slice(-30) }) });
      setLines([...asked, ...parts.map((p): Line => ({ sender: "twin", content: p }))]);
    } catch (err) {
      setLines(lines);
      setDraft(content);
      setError(say(err));
    } finally {
      setBusy(false);
    }
  }

  if (state.systems.personality.state !== "ready") return null;
  return (
    <Section title={T.tryTitle} body={T.tryBody}>
      <div ref={thread} aria-live="polite" className="flex h-80 flex-col gap-2 overflow-y-auto rounded-2xl bg-cream p-4">
        {lines.length === 0 && <p className="m-auto text-sm text-ink-soft">{T.tryEmpty}</p>}
        {lines.map((l, i) => (
          <p key={i} className={`max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-[15px] ${l.sender === "fan" ? "self-end bg-ink text-white" : "self-start bg-white"}`}>{l.content}</p>
        ))}
        {busy && (
          <p role="status" aria-label={t.common.loading} className="flex gap-1 self-start rounded-2xl bg-white px-4 py-4">
            {[0, 1, 2].map((i) => <span key={i} className="typing-dot h-2 w-2 rounded-full bg-ink-soft" style={{ animationDelay: `${i * 150}ms` }} />)}
          </p>
        )}
      </div>
      {error && <Alert>{error}</Alert>}
      <form onSubmit={send} className="flex items-center gap-3">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t.chat.write} aria-label={t.chat.write} maxLength={2000} className={`${inputClass} mt-0`} />
        <button disabled={!draft.trim() || busy} className={primary}>{t.chat.send}</button>
      </form>
    </Section>
  );
}

// ---------------------------------------------------------------- going public

/** Sent, live, paused or held: nothing left to fill in. */
export const isSent = (state: IdentityState) => state.onHold || state.status === "live" || state.status === "paused" || state.publish?.status === "pending";

export function Publish({ state, set }: SectionProps) {
  const { t } = useI18n();
  const T = t.identity;
  const say = useIdentityError();
  const [legalName, setLegalName] = useState("");
  const [files, setFiles] = useState<{ id?: { path: string; name: string }; authorization?: { path: string; name: string } }>({});
  const [uploading, setUploading] = useState<"id" | "authorization">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function pick(document: "id" | "authorization", file?: File) {
    if (!file) return;
    setError(undefined);
    if (!(PHOTO_TYPES as readonly string[]).includes(file.type) || file.size > 15 * 1024 * 1024) return setError(t.onboarding.photos.dropHint);
    setUploading(document);
    try {
      const slot = await api<{ bucket: string; path: string; token: string }>("/api/creator/verification/id-upload-url", { method: "POST", body: JSON.stringify({ contentType: file.type, document }) });
      await uploadSigned(slot.bucket, slot.path, slot.token, file, file.type);
      setFiles((f) => ({ ...f, [document]: { path: slot.path, name: file.name } }));
    } catch {
      setError(T.errors.file_missing);
    } finally {
      setUploading(undefined);
    }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!state.profile.category) return setError(T.errors.profile_first);
    if (!state.profile.avatarUrl) return setError(T.errors.photo_first);
    if (legalName.trim().length < 2 || !files.id || !files.authorization) return setError(T.required);
    setBusy(true);
    setError(undefined);
    try {
      set(await api<IdentityState>("/api/creator/publish", { method: "POST", body: JSON.stringify({ legalName, idDocumentPath: files.id.path, authorizationPath: files.authorization.path }) }));
    } catch (err) {
      setError(say(err));
    } finally {
      setBusy(false);
    }
  }

  if (isSent(state)) {
    const live = !state.onHold && state.status === "live";
    return (
      <Section title={T.publishTitle}>
        <p className={`rounded-2xl p-5 ${live ? "bg-mint/10 text-[#1d8a60]" : "bg-cream"}`}>{state.onHold ? T.onHold : live ? T.publishLive : state.status === "paused" ? T.publishPaused : T.publishWaiting}</p>
      </Section>
    );
  }
  if (state.systems.personality.state !== "ready") return <Section title={T.publishTitle} body={T.publishBody}><p className="text-sm text-ink-soft">{T.tryFirst}</p></Section>;
  return (
    <Section title={T.publishTitle} body={T.publishBody}>
      <form onSubmit={send} className="flex flex-col gap-5">
        {state.publish?.status === "rejected" && <Alert>{fmt(T.publishRejected, { note: state.publish.note ?? "" })}</Alert>}
        <label className={labelClass}>
          {T.legalName}<Star />
          <input value={legalName} onChange={(e) => setLegalName(e.target.value)} maxLength={120} autoComplete="name" aria-required className={inputClass} />
        </label>
        {(["id", "authorization"] as const).map((d) => (
          <div key={d}>
            <p className={labelClass}>{d === "id" ? T.idDocument : T.authorization}<Star /></p>
            {d === "authorization" && <p className="mt-1 text-sm text-ink-soft">{T.authorizationHint}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <label className={`${secondary} cursor-pointer focus-within:ring-4 focus-within:ring-coral/20 ${uploading ? "pointer-events-none opacity-60" : ""}`}>
                {uploading === d ? t.common.busy : T.chooseFile}
                <input type="file" accept={PHOTO_TYPES.join(",")} disabled={Boolean(uploading)} aria-label={`${T.chooseFile}: ${d === "id" ? T.idDocument : T.authorization}`} className="sr-only"
                  onChange={(e) => { void pick(d, e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              {files[d] && <span className="min-w-0 break-all text-sm font-medium text-[#1d8a60]">✓ {T.chosen} · {files[d].name}</span>}
            </div>
          </div>
        ))}
        {error && <Alert>{error}</Alert>}
        <button disabled={busy || Boolean(uploading)} className={`${primary} self-start`}>{busy ? t.common.busy : T.send}</button>
      </form>
    </Section>
  );
}

// ---------------------------------------------------------------- pause

export function PauseControl({ state, set }: SectionProps) {
  const { t } = useI18n();
  const D = t.creatorDash;
  const [asking, setAsking] = useState(false);
  const paused = state.status === "paused";
  if (state.onHold || !(state.status === "live" || (paused && state.systems.personality.state === "ready"))) return null;
  const title = paused ? t.identity.resume : D.pause, body = paused ? t.identity.resumeBody : D.pauseBody;
  return (
    <Section title={title} body={body}>
      <button type="button" onClick={() => setAsking(true)} className={`${secondary} self-start`}>{title}</button>
      {asking && <ConfirmDialog title={title} body={body} action={title} onClose={() => setAsking(false)} onConfirm={async () => set(await identityApi("/pause", "POST", { paused: !paused }))} />}
    </Section>
  );
}
