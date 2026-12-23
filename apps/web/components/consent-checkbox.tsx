"use client";
import { useI18n } from "./i18n-provider";

export function ConsentCheckbox() {
  const { t } = useI18n();
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-sand p-4 text-sm leading-snug transition has-[:checked]:border-coral has-[:checked]:bg-coral/5">
      <input name="accept" type="checkbox" className="peer sr-only" />
      <span
        aria-hidden
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 border-[#c9bcae] text-xs font-extrabold text-transparent transition peer-checked:border-coral peer-checked:bg-coral peer-checked:text-white peer-focus-visible:ring-4 peer-focus-visible:ring-coral/20"
      >
        ✓
      </span>
      <span className="text-ink-soft">{t.auth.consent}</span>
    </label>
  );
}

export const inputClass =
  "mt-1.5 w-full rounded-2xl border border-line bg-white px-4 py-3.5 outline-none transition placeholder:text-ink-soft/60 focus:border-coral focus:ring-4 focus:ring-coral/15";
export const labelClass = "block text-sm font-medium";
