import Link from "next/link";
import { getI18n, lp } from "@/lib/i18n";
import { AuthForm } from "../auth-form";

export default async function LoginPage() {
  const { lang, t } = await getI18n();
  return (
    <>
      <h1 className="font-display text-4xl font-semibold tracking-tight">{t.auth.loginTitle}</h1>
      <p className="mt-2 text-ink-soft">{t.auth.loginSubtitleCreator}</p>
      <div className="mt-7">
        <AuthForm mode="login" />
      </div>
      <p className="mt-6 text-center text-sm text-ink-soft">
        {t.auth.newHere}{" "}
        <Link href={lp(lang, "/signup")} className="font-semibold text-coral hover:underline">{t.auth.createLink}</Link>
      </p>
    </>
  );
}
