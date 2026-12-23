"use client";
import { AgeVerificationInput, localizeIssues } from "@twinme/shared";
import { useState } from "react";
import { ConsentCheckbox, inputClass, labelClass } from "@/components/consent-checkbox";
import { useI18n } from "@/components/i18n-provider";
import { safeNext } from "@/lib/safe-next";
import { supabaseBrowser } from "@/lib/supabase/browser";

export function CompleteProfileForm() {
  const { t, lp } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    // The website is the creator site: a new Google account made here is a creator account.
    const input = { dateOfBirth: form.get("dateOfBirth"), acceptedTerms: form.get("accept") === "on", accountType: "creator" };
    const parsed = AgeVerificationInput.safeParse(input);
    if (!parsed.success) return setError(localizeIssues(parsed.error.issues, t));

    setBusy(true);
    const res = await fetch("/api/me/age-verification", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(parsed.data),
    }).catch(() => null);
    if (!res?.ok) {
      setBusy(false);
      if (res?.status === 403) {
        setError(t.auth.errors.underAge);
        await supabaseBrowser().auth.signOut();
      } else setError(res ? t.auth.errors.generic : t.auth.errors.network);
      return;
    }
    // A full load: the router may remember that the next page sent them here.
    window.location.replace(safeNext(new URLSearchParams(window.location.search).get("next"), lp("/onboarding")));
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <label className={labelClass}>
        {t.auth.dob}
        <input name="dateOfBirth" type="date" required className={inputClass} />
      </label>
      <ConsentCheckbox />
      {error && <p role="alert" className="whitespace-pre-line rounded-xl bg-coral/10 px-3 py-2 text-sm text-coral">{error}</p>}
      <button
        disabled={busy}
        className="bg-sunrise mt-2 rounded-full px-4 py-4 font-bold text-white shadow-lg shadow-coral/25 transition hover:scale-[1.01] disabled:opacity-60"
      >
        {busy ? t.common.busy : t.common.continue}
      </button>
    </form>
  );
}
