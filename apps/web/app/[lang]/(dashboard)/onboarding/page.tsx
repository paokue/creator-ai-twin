import { Suspense } from "react";
import { OnboardingWizard } from "@/components/onboarding/wizard";
import { creatorOnly } from "../creator-only";

export default function OnboardingPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10 md:px-10">
      <Suspense fallback={<div className="h-80 animate-pulse rounded-3xl bg-sand" />}>
        <Guarded />
      </Suspense>
    </main>
  );
}

async function Guarded() {
  await creatorOnly("/onboarding");
  return <OnboardingWizard testMode={(process.env.VERIFICATION_PROVIDER ?? "test") === "test"} />;
}
