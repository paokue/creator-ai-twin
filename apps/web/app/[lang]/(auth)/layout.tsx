import { LanguageSwitcher } from "@/components/language-switcher";
import { Logo } from "@/components/logo";
import { getI18n, lp } from "@/lib/i18n";

/** Same look as the mobile auth screens: cream, soft sunrise glows, floating form card. */
export default async function AuthLayout({ children }: LayoutProps<"/[lang]">) {
  const { lang } = await getI18n();
  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <div className="grain pointer-events-none absolute inset-0 opacity-50" />
      <div className="bg-sunrise pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full opacity-30 blur-3xl" />
      <div className="bg-sunrise pointer-events-none absolute -bottom-48 -left-48 h-[460px] w-[460px] rounded-full opacity-20 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-1/4 h-72 w-72 rounded-full bg-plum opacity-10 blur-3xl" />

      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <Logo href={lp(lang)} />
        <LanguageSwitcher />
      </header>

      <main className="relative flex flex-1 items-center justify-center px-5 pb-16">
        <div className="animate-rise w-full max-w-md">
          <div className="rounded-[2rem] border border-line bg-white/85 p-7 shadow-[0_30px_80px_-40px_rgba(255,95,69,0.45)] backdrop-blur sm:p-9">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
