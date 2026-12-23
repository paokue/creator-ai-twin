"use client";
import { Eye, LoaderCircle } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import type { Revealed } from "@/app/actions";
import { useAdminI18n } from "./i18n";

/** Shows private content only after a click; the server logs the access first. */
export function Reveal({ label, action }: { label: string; action: () => Promise<Revealed> }) {
  const { t } = useAdminI18n();
  const [shown, setShown] = useState<Revealed>();
  const [pending, start] = useTransition();

  if (shown && !shown.error) {
    if (shown.text) return <blockquote className="whitespace-pre-wrap rounded-xl bg-canvas p-4">{shown.text}</blockquote>;
    if (shown.media === "audio") return <audio controls src={shown.url} className="h-10 max-w-full" />;
    // Private link that expires in a minute, so next/image (which caches) must not be used.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={shown.url} alt={label} className="max-h-72 max-w-full rounded-xl" />;
  }
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" disabled={pending} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-sand px-3 py-1.5 text-sm font-semibold hover:bg-line"
        onClick={() => start(async () => setShown(await action().catch((e) => { unstable_rethrow(e); return { error: t.errors.generic }; })))}>
        {pending ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : <Eye size={15} aria-hidden />}
        {label}
      </button>
      {shown?.error && <span role="alert" className="text-sm text-danger">{shown.error}</span>}
    </span>
  );
}
