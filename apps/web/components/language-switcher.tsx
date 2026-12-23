"use client";
import { SUPPORTED_LOCALES, type Locale } from "@twinme/shared";
import { usePathname, useRouter } from "next/navigation";
import { saveLocaleCookie } from "@/lib/locale-cookie";
import { useI18n } from "./i18n-provider";

const SHORT: Record<Locale, string> = { en: "EN", ko: "한국어", vi: "Tiếng Việt" };

/** EN | 한국어 | Tiếng Việt toggle. Remembers the choice (cookie) and saves it to the profile when signed in. */
export function LanguageSwitcher({ dark = false }: { dark?: boolean }) {
  const { lang, t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();

  function switchTo(next: Locale) {
    if (next === lang) return;
    saveLocaleCookie(next);
    fetch("/api/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ locale: next }),
    }).catch(() => {});
    const rest = pathname.split("/").slice(2).join("/");
    router.replace(`/${next}${rest ? `/${rest}` : ""}${window.location.search}`);
  }

  return (
    <div
      role="group"
      aria-label={t.language.label}
      className={`inline-flex rounded-full border p-0.5 text-xs font-semibold ${
        dark ? "border-white/15 bg-white/5" : "border-line bg-white/80"
      }`}
    >
      {SUPPORTED_LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={l === lang}
          onClick={() => switchTo(l)}
          className={`whitespace-nowrap rounded-full px-2.5 py-1.5 sm:px-3 transition ${
            l === lang ? "bg-ink text-white" : dark ? "text-white/70 hover:text-white" : "text-ink-soft hover:text-ink"
          }`}
        >
          {SHORT[l]}
        </button>
      ))}
    </div>
  );
}
