"use client";
import { SYSTEM_PERMISSIONS } from "@twinme/shared";
import Link from "next/link";
import { useI18n } from "@/components/i18n-provider";
import { Learned, Materials, Permissions, Profile, Publish, Systems, TryChat, isSent } from "@/components/identity/sections";
import type { SectionProps } from "@/components/identity/state";
import { StepHeader, primary, secondary } from "./steps";

/** Step 6: public profile, own words, build, and a private test chat. */
export function PersonalityStep({ state, set, onDone }: SectionProps & { onDone: () => void }) {
  const { t } = useI18n();
  const T = t.onboarding.launch;
  const ready = state.systems.personality.state === "ready";
  const missing = !state.profile.avatarUrl ? T.needPhoto : !state.profile.category ? T.needProfile : !ready ? T.needBuild : null;
  const refused = SYSTEM_PERMISSIONS.personality.filter((p) => !state.permissions[p].granted);
  return (
    <div className="flex flex-col gap-5">
      <StepHeader title={T.personalityTitle} body={T.personalityBody} />
      <Profile state={state} set={set} />
      {refused.length > 0 && <Permissions state={state} set={set} only={refused} />}
      <Materials state={state} set={set} />
      <Systems state={state} set={set} only={["personality"]} />
      <Learned state={state} />
      <TryChat state={state} />
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" disabled={Boolean(missing)} onClick={onDone} className={primary}>{T.toPublish}</button>
        {missing && <p className="text-sm text-ink-soft">{missing}</p>}
      </div>
    </div>
  );
}

/** Step 7: the documents for the review. Photos and voice can be built meanwhile. */
export function PublishStep({ state, set, onBack }: SectionProps & { onBack: () => void }) {
  const { t, lp } = useI18n();
  const T = t.onboarding.launch;
  return (
    <div className="flex flex-col gap-5">
      <Publish state={state} set={set} />
      <Systems state={state} set={set} only={["appearance", "voice"]} title={T.moreTitle} body={T.moreBody} />
      <div className="flex flex-wrap gap-3">
        {isSent(state) ? (
          <Link href={lp("/dashboard")} className={primary}>{T.dashboard}</Link>
        ) : (
          <button type="button" onClick={onBack} className={secondary}>← {t.onboarding.stepsNavLaunch[0]}</button>
        )}
      </div>
    </div>
  );
}
