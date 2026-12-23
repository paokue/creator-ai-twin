"use client";
import { Plus } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { startChat } from "@/app/actions";
import { useAdminI18n } from "./i18n";

export function NewChat({ emails, creators }: { emails: string[]; creators: { id: string; name: string }[] }) {
  const { t, cancel } = useAdminI18n();
  const C = t.chats;
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const input = "mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 font-normal";

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email")).trim();
    if (!email) return setError(t.errors.fan_not_found);
    setError(undefined);
    start(async () => {
      try {
        setError((await startChat(email, String(form.get("creator"))))?.error);
      } catch (err) {
        unstable_rethrow(err); // the redirect to the chat
        setError(t.errors.generic);
      }
    });
  }

  return (
    <>
      <button type="button" onClick={() => { setError(undefined); dialog.current?.showModal(); }} className="inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 font-semibold text-white hover:bg-ink/85">
        <Plus size={18} aria-hidden />{C.start}
      </button>
      <dialog ref={dialog} aria-labelledby="nc" className="w-[min(440px,calc(100vw-32px))] rounded-3xl bg-white p-6 text-ink">
        <h2 id="nc" className="text-lg font-bold">{C.start}</h2>
        <p className="mt-1.5 text-ink-soft">{creators.length ? C.startBody : C.noLive}</p>
        <form onSubmit={submit} noValidate>
          {creators.length > 0 && (
            <>
              <label className="mt-4 block text-sm font-semibold">{C.customer} <span className="text-danger">*</span>
                <input name="email" type="email" list="fan-emails" autoComplete="off" aria-invalid={Boolean(error)} className={`${input} ${error ? "border-danger" : ""}`} />
              </label>
              <datalist id="fan-emails">{emails.map((m) => <option key={m} value={m} />)}</datalist>
              {error && <p role="alert" className="mt-1.5 text-sm text-danger">{error}</p>}
              <label className="mt-4 block text-sm font-semibold">{C.creator} <span className="text-danger">*</span>
                <select name="creator" className={input}>{creators.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              </label>
            </>
          )}
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={() => dialog.current?.close()} className="rounded-xl bg-sand px-4 py-2.5 font-semibold hover:bg-line">{cancel}</button>
            {creators.length > 0 && <button disabled={pending} className="rounded-xl bg-ink px-4 py-2.5 font-semibold text-white disabled:opacity-70">{pending ? t.common.working : C.open}</button>}
          </div>
        </form>
      </dialog>
    </>
  );
}
