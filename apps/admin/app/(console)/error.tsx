"use client";
import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { useAdminI18n } from "@/components/i18n";

export default function ConsoleError({ reset }: { error: Error; reset: () => void }) {
  const { t } = useAdminI18n();
  const router = useRouter();
  return (
    <div className="rounded-2xl bg-white px-5 py-14 text-center">
      <p className="text-ink-soft">{t.common.loadFailed}</p>
      <button type="button" className="mt-4 rounded-xl bg-ink px-4 py-2.5 font-semibold text-white"
        onClick={() => startTransition(() => { router.refresh(); reset(); })}>{t.common.retry}</button>
    </div>
  );
}
