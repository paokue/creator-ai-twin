import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ManageIdentity } from "@/components/identity/manage";
import { getI18n, lp } from "@/lib/i18n";
import { creatorOnly } from "../creator-only";

export default function IdentityPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10 md:px-10">
      <Suspense fallback={<div className="h-80 animate-pulse rounded-3xl bg-sand" />}>
        <Guarded />
      </Suspense>
    </main>
  );
}

async function Guarded() {
  const creator = await creatorOnly("/identity");
  if (creator?.verification_status !== "verified") redirect(lp((await getI18n()).lang, "/onboarding"));
  return <ManageIdentity />;
}
