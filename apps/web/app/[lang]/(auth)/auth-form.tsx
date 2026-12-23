"use client";
import { CONSENT_VERSIONS, SignUpInput, localizeError, localizeIssues } from "@twinme/shared";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ConsentCheckbox, inputClass, labelClass } from "@/components/consent-checkbox";
import { GoogleButton, OrDivider } from "@/components/google-button";
import { useI18n } from "@/components/i18n-provider";
import { safeNext } from "@/lib/safe-next";
import { supabaseBrowser } from "@/lib/supabase/browser";

export function AuthForm({ mode }: { mode: "signup" | "login" }) {
  const router = useRouter();
  const { lang, t, lp } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState<string | null>(null);
  const confirmUrl = () => `${window.location.origin}/auth/callback?flow=email&next=${encodeURIComponent(lp("/onboarding"))}`;

  async function resend() {
    setBusy(true);
    setError(null);
    const { error } = await supabaseBrowser().auth.resend({ type: "signup", email: waiting!, options: { emailRedirectTo: confirmUrl() } });
    if (error) setError(localizeError(error.message, t));
    else setNotice(t.auth.emailSent);
    setBusy(false);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const supabase = supabaseBrowser();
    try {
      if (mode === "login") {
        setBusy(true);
        const { error } = await supabase.auth.signInWithPassword({
          email: String(form.get("email")),
          password: String(form.get("password")),
        });
        if (error) throw error;
        router.replace(safeNext(new URLSearchParams(window.location.search).get("next"), lp("/dashboard")));
        return;
      }

      if (form.get("accept") !== "on") return setError(t.auth.errors.acceptTerms);
      const parsed = SignUpInput.safeParse({
        email: form.get("email"),
        password: form.get("password"),
        displayName: form.get("displayName"),
        dateOfBirth: form.get("dateOfBirth"),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        locale: lang,
      });
      if (!parsed.success) return setError(localizeIssues(parsed.error.issues, t));
      const v = parsed.data;
      setBusy(true);
      const { data, error } = await supabase.auth.signUp({
        email: v.email,
        password: v.password,
        options: {
          // The website is the creator site: accounts made here are creator accounts.
          data: {
            display_name: v.displayName, date_of_birth: v.dateOfBirth, timezone: v.timezone, locale: v.locale, account_type: "creator",
            // Kept with the account when the email must be confirmed first; POST /api/creator/apply records it.
            accepted: { fan_terms: CONSENT_VERSIONS.fan_terms, ai_disclosure: CONSENT_VERSIONS.ai_disclosure },
          },
          emailRedirectTo: confirmUrl(),
        },
      });
      if (error) throw error;
      // No email is sent to an address that already has an account, and Supabase only hints at it like this.
      if (data.user?.identities?.length === 0) return setError(t.auth.errors.emailTaken);
      if (!data.session) {
        setNotice(t.auth.checkEmail);
        setWaiting(v.email);
        return;
      }
      for (const type of ["fan_terms", "ai_disclosure"] as const) {
        await fetch("/api/me/consents", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ type, version: CONSENT_VERSIONS[type], granted: true }),
        });
      }
      router.replace(lp("/onboarding"));
    } catch (err) {
      setError(localizeError(err instanceof Error ? err.message : t.auth.errors.generic, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Suspense>
        <OAuthError />
      </Suspense>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {mode === "signup" && (
          <>
            <label className={labelClass}>
              {t.auth.displayName}
              <input name="displayName" placeholder={t.auth.displayNamePhCreator} required className={inputClass} />
            </label>
            <label className={labelClass}>
              {t.auth.dob}
              <input name="dateOfBirth" type="date" required className={inputClass} />
            </label>
          </>
        )}
        <label className={labelClass}>
          {t.auth.email}
          <input name="email" type="email" placeholder={t.auth.emailPh} required className={inputClass} />
        </label>
        <label className={labelClass}>
          {t.auth.password}
          <input
            name="password"
            type="password"
            placeholder={mode === "signup" ? t.auth.passwordPhNew : t.auth.passwordPhLogin}
            minLength={8}
            required
            className={inputClass}
          />
        </label>
        {mode === "signup" && <ConsentCheckbox />}
        {error && <p role="alert" className="whitespace-pre-line rounded-xl bg-coral/10 px-3 py-2 text-sm text-coral">{error}</p>}
        {notice && <p className="rounded-xl bg-mint/10 px-3 py-2 text-sm text-mint">{notice}</p>}
        {waiting && (
          <button type="button" disabled={busy} onClick={resend} className="self-start text-sm font-semibold text-coral hover:underline disabled:opacity-60">
            {t.auth.resendEmail}
          </button>
        )}
        <button
          disabled={busy}
          className="bg-sunrise mt-2 rounded-full px-4 py-4 font-bold text-white shadow-lg shadow-coral/25 transition hover:scale-[1.01] disabled:opacity-60"
        >
          {busy ? t.common.busy : mode === "signup" ? t.common.createAccount : t.common.signIn}
        </button>
      </form>
      <div className="my-5">
        <OrDivider label={t.common.or} />
      </div>
      <GoogleButton next={mode === "signup" ? lp("/onboarding") : undefined} />
    </>
  );
}

function OAuthError() {
  const params = useSearchParams();
  const { t } = useI18n();
  const failed = params.get("error");
  if (failed !== "google" && failed !== "email_link") return null;
  return (
    <p role="alert" className="mb-4 rounded-xl bg-coral/10 px-3 py-2 text-sm text-coral">
      {failed === "google" ? t.auth.errors.googleFailed : t.auth.errors.emailLinkFailed}
    </p>
  );
}
