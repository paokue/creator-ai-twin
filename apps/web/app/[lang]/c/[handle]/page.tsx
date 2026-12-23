import { DISCLOSURE, fmt } from "@twinme/shared";
import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Logo } from "@/components/logo";
import { getI18n, lp } from "@/lib/i18n";
import { supabaseServer } from "@/lib/supabase/server";

type Props = PageProps<"/[lang]/c/[handle]">;

/** Only live creators, and only what is public (public_creators). */
const findCreator = cache(async (handle: string) => {
  const supabase = await supabaseServer();
  const { data } = await supabase.from("public_creators").select("creator_id, display_name, bio, avatar_url").eq("handle", handle).maybeSingle();
  return data as { creator_id: string; display_name: string; bio: string | null; avatar_url: string | null } | null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { t } = await getI18n();
  const creator = await findCreator((await params).handle);
  if (!creator) return { title: "TwinMe", robots: { index: false } };
  const title = fmt(t.creator.shareText, { name: creator.display_name });
  const description = creator.bio ?? undefined;
  return { title, description, openGraph: { title, description, siteName: "TwinMe", type: "profile", images: creator.avatar_url ? [creator.avatar_url] : undefined } };
}

/** Where a shared creator link leads: a short public profile that opens the app. */
export default async function SharedCreatorPage({ params }: Props) {
  const { lang } = await getI18n();
  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <div className="bg-sunrise pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full opacity-30 blur-3xl" />
      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <Logo href={lp(lang)} />
        <Suspense>
          <LanguageSwitcher />
        </Suspense>
      </header>
      <main className="relative flex flex-1 items-center justify-center px-5 pb-16">
        <div className="w-full max-w-md rounded-[2rem] bg-white p-8 text-center">
          <Suspense fallback={<div className="h-72" />}>
            <Profile params={params} />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

async function Profile({ params }: Pick<Props, "params">) {
  const { lang, t } = await getI18n();
  const creator = await findCreator((await params).handle);
  if (!creator) return <p className="py-16 text-ink-soft">{t.creator.unavailable}</p>;
  const name = creator.display_name;
  return (
    <div className="flex flex-col items-center gap-3">
      {creator.avatar_url ? (
        // eslint-disable-next-line @next/next/no-img-element -- pictures come from storage, whose address differs per environment
        <img src={creator.avatar_url} alt={name} className="h-32 w-32 rounded-full object-cover" />
      ) : (
        <div aria-hidden className="bg-sunrise flex h-32 w-32 items-center justify-center rounded-full font-display text-5xl font-semibold text-white">
          {name.charAt(0)}
        </div>
      )}
      <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">{name}</h1>
      {creator.bio && <p className="text-ink-soft">{creator.bio}</p>}
      <a href={`twinme://creator/${creator.creator_id}`} className="bg-sunrise mt-4 w-full rounded-2xl px-6 py-3.5 font-semibold text-white">
        {t.creator.openApp}
      </a>
      <p className="text-sm text-ink-soft">{t.creator.openAppHint}</p>
      <p className="text-xs text-ink-soft">{DISCLOSURE[lang].profileNote(name)}</p>
    </div>
  );
}
