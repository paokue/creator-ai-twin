import { LanguageSwitcher } from "@/components/language-switcher";
import { Logo } from "@/components/logo";
import { getI18n, lp } from "@/lib/i18n";
import { Suspense } from "react";
import { DashboardNav } from "./nav";

export default async function DashboardLayout({ children }: LayoutProps<"/[lang]">) {
  const { lang, t } = await getI18n();
  const D = t.dashboard;

  return (
    <div className="flex flex-1">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-white/60 p-5 md:flex">
        <Logo href={lp(lang)} />
        <Suspense><DashboardNav /></Suspense>
        <div className="mt-auto flex flex-col gap-4">
          <LanguageSwitcher />
          <div className="rounded-2xl bg-sand p-4 text-xs leading-relaxed text-ink-soft">{D.sidebarNote}</div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 md:hidden">
          <Suspense><DashboardNav compact /></Suspense>
          <LanguageSwitcher />
        </div>
        {children}
      </div>
    </div>
  );
}
