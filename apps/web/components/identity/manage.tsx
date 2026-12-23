"use client";
import { useI18n } from "@/components/i18n-provider";
import { Alert } from "@/components/onboarding/steps";
import { Learned, Materials, PauseControl, Permissions, Profile, Publish, Systems, TryChat } from "./sections";
import { useIdentity } from "./state";

/** Everything about the creator's digital identity on one page, after the setup. */
export function ManageIdentity() {
  const { t } = useI18n();
  const { state, set, failed } = useIdentity();
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">{t.identity.title}</h1>
        <p className="mt-1 text-ink-soft">{t.identity.subtitle}</p>
      </header>
      {failed && <Alert>{t.auth.errors.network}</Alert>}
      {!state && !failed && <div className="h-80 animate-pulse rounded-3xl bg-sand" aria-label={t.common.loading} />}
      {state && (
        <>
          <Systems state={state} set={set} />
          <TryChat state={state} />
          <Materials state={state} set={set} />
          <Learned state={state} />
          <Profile state={state} set={set} />
          <Permissions state={state} set={set} />
          <Publish state={state} set={set} />
          <PauseControl state={state} set={set} />
        </>
      )}
    </div>
  );
}
