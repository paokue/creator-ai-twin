"use client";
import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/components/i18n-provider";
import { isSent } from "@/components/identity/sections";
import { useIdentity } from "@/components/identity/state";
import { api } from "./client";
import { PersonalityStep, PublishStep } from "./launch";
import { Alert, ApplyStep, ConsentStep, IdentityStep, NoticeStep, PhotosStep, VoiceStep, type Onboarding } from "./steps";

const ORDER = ["apply", "identity", "consent", "photos", "voice"] as const;

/** Creator onboarding: profile → face scan → consent → photos → voice → personality → going public (spec 4.1, Phase 1). */
export function OnboardingWizard({ testMode }: { testMode: boolean }) {
  const { t } = useI18n();
  const T = t.onboarding;
  const [state, setState] = useState<Onboarding | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setState(await api<Onboarding>("/api/creator/onboarding"));
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    api<Onboarding>("/api/creator/onboarding").then(setState, () => setFailed(true));
  }, []);

  const step = state?.step;
  // The last two steps come from the digital identity itself.
  const identity = useIdentity(step === "done");
  const [chosen, setChosen] = useState<"personality" | "publish">();
  const built = identity.state?.systems.personality.state === "ready" && Boolean(identity.state.profile.category && identity.state.profile.avatarUrl);
  const sent = Boolean(identity.state && isSent(identity.state));
  const [opened, setOpened] = useState(false);
  if (identity.state && !opened) {
    // Come back to where they left off; after that only the buttons move on.
    setOpened(true);
    setChosen(built || sent ? "publish" : "personality");
  }
  const labels = [...T.stepsNav, ...T.stepsNavLaunch];
  const current =
    step === "fan_account"
      ? 0
      : step === "review" || step === "rejected"
        ? 1
        : step === "done"
          ? sent ? labels.length : ORDER.length + (chosen === "publish" ? 1 : 0)
          : ORDER.indexOf(step as (typeof ORDER)[number]);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">{T.title}</h1>
        <p className="mt-1 text-ink-soft">{T.subtitle}</p>
      </header>

      {/* progress */}
      <ol className="grid grid-cols-7 gap-1.5 sm:gap-2" aria-label={T.title}>
        {labels.map((label, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <li key={label} aria-current={active ? "step" : undefined} className="flex flex-col gap-2">
              <div className={`h-1.5 rounded-full ${done ? "bg-mint" : active ? "bg-sunrise" : "bg-line"}`} />
              <span className={`${active ? "whitespace-nowrap" : "hidden sm:block"} text-xs font-semibold ${active ? "text-ink" : done ? "text-mint" : "text-ink-soft"}`}>
                {done ? "✓ " : ""}
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      {testMode && (
        <p className="rounded-xl bg-amber/15 px-4 py-2.5 text-sm text-[#8a5a00]">⚠︎ {T.testMode}</p>
      )}

      {failed && <p className="rounded-xl bg-coral/10 px-4 py-3 text-sm text-coral">{t.auth.errors.network}</p>}
      {!state && !failed && <div className="h-80 animate-pulse rounded-3xl bg-sand" aria-label={t.common.loading} />}

      {step === "fan_account" && <NoticeStep kind="fanAccount" />}
      {step === "apply" && <ApplyStep onDone={refresh} />}
      {step === "identity" && state && <IdentityStep state={state} onDone={refresh} />}
      {step === "review" && <NoticeStep kind="review" />}
      {step === "rejected" && <NoticeStep kind="rejected" />}
      {step === "consent" && state && <ConsentStep state={state} onDone={refresh} />}
      {step === "photos" && state && <PhotosStep state={state} onChange={refresh} onDone={refresh} />}
      {step === "voice" && state && <VoiceStep state={state} onDone={refresh} />}
      {step === "done" && identity.failed && <Alert>{t.auth.errors.network}</Alert>}
      {step === "done" && !identity.state && !identity.failed && <div className="h-80 animate-pulse rounded-3xl bg-sand" aria-label={t.common.loading} />}
      {identity.state && chosen === "personality" && <PersonalityStep state={identity.state} set={identity.set} onDone={() => { setChosen("publish"); window.scrollTo({ top: 0 }); }} />}
      {identity.state && chosen === "publish" && <PublishStep state={identity.state} set={identity.set} onBack={() => { setChosen("personality"); window.scrollTo({ top: 0 }); }} />}
    </div>
  );
}
