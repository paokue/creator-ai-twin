"use client";
import { LoaderCircle } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import { useAdminI18n } from "./i18n";

type Props = {
  label: string;
  title?: string;
  body: string;
  /** Server action, with its ids already bound. Receives the reason. */
  action: (reason: string) => Promise<ActionResult>;
  /** Ask for a reason: "required" for anything that affects a person. */
  reason?: "required" | "optional" | "none";
  tone?: "danger" | "primary" | "plain";
  small?: boolean;
};

const TONE = {
  danger: "bg-danger text-white hover:bg-[#b42318]",
  primary: "bg-ink text-white hover:bg-ink/85",
  plain: "bg-sand text-ink hover:bg-line",
};

/** A button that always asks first, then shows progress and any error inside the dialog. */
export function ActionButton({ label, title, body, action, reason = "required", tone = "plain", small }: Props) {
  const { t, cancel } = useAdminI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const missing = reason === "required" && text.trim().length < 3;

  function open() {
    setText("");
    setTried(false);
    setError(undefined);
    dialog.current?.showModal();
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (missing || pending) return;
    setError(undefined);
    start(async () => {
      try {
        const r = await action(text);
        if (r?.error) setError(r.error);
        else dialog.current?.close();
      } catch (e) {
        unstable_rethrow(e);
        setError(t.errors.generic);
      }
    });
  }

  return (
    <>
      <button type="button" onClick={open} className={`whitespace-nowrap rounded-xl font-semibold ${small ? "px-3 py-1.5 text-sm" : "px-4 py-2.5"} ${small && tone === "danger" ? "bg-[#fde7e4] text-[#a3231a] hover:bg-[#fbd5d0]" : TONE[tone]}`}>
        {label}
      </button>
      <dialog ref={dialog} aria-labelledby={`${id}-t`} onCancel={(e) => pending && e.preventDefault()} className="w-[min(440px,calc(100vw-32px))] rounded-3xl bg-white p-6 text-left text-ink">
        <form onSubmit={submit} noValidate>
          <h2 id={`${id}-t`} className="text-lg font-bold">{title ?? label}</h2>
          <p className="mt-1.5 whitespace-normal text-ink-soft">{body}</p>
          {reason !== "none" && (
            <div className="mt-4">
              <label htmlFor={`${id}-r`} className="text-sm font-semibold">
                {reason === "required" ? t.common.reason : t.common.note}
                {reason === "required" && <span className="text-danger"> *</span>}
              </label>
              <textarea id={`${id}-r`} value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={500} placeholder={t.common.reasonPh}
                aria-invalid={tried && missing} aria-describedby={tried && missing ? `${id}-e` : undefined}
                className={`mt-1.5 w-full resize-none rounded-xl border p-3 ${tried && missing ? "border-danger" : "border-line"}`} />
              {tried && missing && <p id={`${id}-e`} className="mt-1 text-sm text-danger">{t.common.reasonRequired}</p>}
            </div>
          )}
          {error && <p role="alert" className="mt-3 rounded-xl bg-[#fde7e4] px-3 py-2 text-sm text-[#a3231a]">{error}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" disabled={pending} onClick={() => dialog.current?.close()} className={`rounded-xl px-4 py-2.5 font-semibold ${TONE.plain}`}>{cancel}</button>
            <button disabled={pending} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 font-semibold disabled:opacity-70 ${TONE[tone === "plain" ? "primary" : tone]}`}>
              {pending && <LoaderCircle size={17} className="animate-spin" aria-hidden />}
              {pending ? t.common.working : label}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
