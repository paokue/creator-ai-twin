"use client";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/i18n-provider";
import { supabaseBrowser } from "@/lib/supabase/browser";

export function SignOutButton({ label }: { label: string }) {
  const router = useRouter();
  const { lp } = useI18n();
  return (
    <button
      className="rounded-full border border-line bg-white px-3 py-1 text-sm hover:bg-sand"
      onClick={async () => {
        await supabaseBrowser().auth.signOut();
        router.replace(lp("/login"));
      }}
    >
      {label}
    </button>
  );
}
