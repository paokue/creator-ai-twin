import { getI18n } from "@/lib/i18n";
import { CompleteProfileForm } from "./form";

export default async function CompleteProfilePage() {
  const { t } = await getI18n();
  return (
    <>
      <h1 className="font-display text-4xl font-semibold tracking-tight">{t.auth.completeTitle}</h1>
      <p className="mt-2 text-ink-soft">{t.auth.completeSubtitle}</p>
      <div className="mt-7">
        <CompleteProfileForm />
      </div>
    </>
  );
}
