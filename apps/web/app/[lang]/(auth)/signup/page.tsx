import Link from "next/link";
import { getI18n, lp } from "@/lib/i18n";
import { AuthForm } from "../auth-form";

export default async function SignUpPage() {
  const { lang, t } = await getI18n();
  return (
    <>
      <h1 className="font-display text-4xl font-semibold tracking-tight">{t.auth.signupTitle}</h1>
      <p className="mt-2 text-ink-soft">{t.auth.signupSubtitleCreator}</p>
      <div className="mt-7">
        <AuthForm mode="signup" />
      </div>
      <p className="mt-6 text-center text-sm text-ink-soft">
        {t.auth.haveAccount}{" "}
        <Link href={lp(lang, "/login")} className="font-semibold text-coral hover:underline">{t.common.signIn}</Link>
      </p>
    </>
  );
}
