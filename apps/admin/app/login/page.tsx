import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand, LanguageSwitch } from "@/components/sidebar";
import { currentAdmin, getI18n } from "@/lib/admin";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.login.title };
}

export default async function LoginPage() {
  if (await currentAdmin()) redirect("/");
  const { lang, t, base } = await getI18n();
  const a = base.auth;
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-between"><Brand name={t.brand} /><LanguageSwitch lang={lang} /></div>
        <h1 className="text-2xl font-bold tracking-tight">{t.login.title}</h1>
        <p className="mb-6 mt-1 text-ink-soft">{t.login.subtitle}</p>
        <LoginForm text={{
          email: a.email, emailPh: a.emailPh, password: a.password, passwordPh: a.passwordPhLogin, submit: base.common.signIn, busy: base.common.busy,
          emailError: a.errors.email, passwordError: a.errors.passwordRequired, network: a.errors.network,
        }} />
      </div>
    </main>
  );
}
