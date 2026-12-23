import { CREATOR_PERMISSIONS, MIN_TRAINING_PHOTOS, fmt, type Dictionary } from "@twinme/shared";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Tag } from "@/components/logo";
import { getI18n, lp } from "@/lib/i18n";
import { supabaseServer } from "@/lib/supabase/server";
import { SignOutButton } from "./sign-out-button";

export default async function DashboardPage() {
  const { t } = await getI18n();
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10 md:px-10">
      <Suspense fallback={<DashboardSkeleton label={t.common.loading} />}>
        <Overview />
      </Suspense>
    </main>
  );
}

const STATUS_DOT = {
  draft: "bg-ink-soft",
  training: "bg-amber",
  review: "bg-plum",
  live: "bg-mint",
  paused: "bg-coral",
} as const;
type Status = keyof typeof STATUS_DOT;

async function Overview() {
  await connection(); // reading the session needs the current time: never while prerendering
  const { lang, t } = await getI18n();
  const D = t.dashboard;
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(lp(lang, "/login"));

  const [{ data: profile }, { data: creator }] = await Promise.all([
    supabase.from("profiles").select("display_name, role, timezone, date_of_birth").eq("id", auth.user.id).single(),
    supabase.from("creators").select("id, handle, verification_status").eq("profile_id", auth.user.id).maybeSingle(),
  ]);
  const [{ data: twin }, { data: consents }, { data: assets }] = creator
    ? await Promise.all([
        supabase.from("twins").select("status, persona_version").eq("creator_id", creator.id).maybeSingle(),
        supabase.from("consents").select("consent_type, granted, created_at").eq("profile_id", auth.user.id).order("created_at", { ascending: false }),
        supabase.from("creator_assets").select("kind, status").eq("creator_id", creator.id).eq("status", "accepted"),
      ])
    : [{ data: null }, { data: null }, { data: null }];
  const latest = (type: string) => consents?.find((c) => c.consent_type === type)?.granted === true;
  const acceptedPhotos = assets?.filter((a) => a.kind === "photo").length ?? 0;
  const voiceDone = Boolean(assets?.some((a) => a.kind === "voice_live_phrase") && assets?.some((a) => a.kind === "voice_sample"));

  if (profile && !profile.date_of_birth) redirect(lp(lang, "/complete-profile"));
  if (profile?.role === "fan") redirect(lp(lang, "/onboarding")); // says that this is a fan account

  const decided = latest("training_storage") && CREATOR_PERMISSIONS.every((x) => consents?.some((c) => c.consent_type === x));
  const { data: personality } = creator ? await supabase.rpc("identity_ready", { p_creator: creator.id, p_system: "personality" }) : { data: false };
  const name = profile?.display_name ?? auth.user.email ?? "there";
  const verified = creator?.verification_status === "verified";
  const doneFlags = [
    true,
    verified,
    decided,
    // Photos and voice are optional: without the permission there is nothing to do.
    decided && (!latest("likeness_clone") || acceptedPhotos >= MIN_TRAINING_PHOTOS),
    decided && (!latest("voice_clone") || voiceDone),
    personality === true,
    twin?.status === "live" || twin?.status === "paused",
  ];
  const steps = D.steps.map((s, i) => ({ ...s, done: Boolean(doneFlags[i]) }));
  const doneCount = steps.filter((s) => s.done).length;
  const nextIndex = steps.findIndex((s) => !s.done);
  const next = nextIndex >= 0 ? steps[nextIndex] : undefined;
  const reviewing = twin?.status === "review"; // the documents are with our team
  const statusKey: Status = twin?.status && twin.status in STATUS_DOT ? (twin.status as Status) : "draft";
  const status = { label: D.status[statusKey], dot: STATUS_DOT[statusKey] };
  const role = (profile?.role ?? "fan") as keyof Dictionary["common"]["roles"];

  return (
    <div className="animate-rise">
      <header className="flex flex-wrap items-end gap-4">
        <div>
          <p className="text-sm text-ink-soft">{greeting(t)} 👋</p>
          <h1 className="font-display text-4xl font-semibold tracking-tight">{name}</h1>
        </div>
        <div className="ml-auto flex items-center gap-3 text-sm text-ink-soft">
          <span className="rounded-full border border-line bg-white px-3 py-1">{t.common.roles[role]}</span>
          <span className="rounded-full border border-line bg-white px-3 py-1">{profile?.timezone}</span>
          <SignOutButton label={t.common.signOut} />
        </div>
      </header>

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        {/* twin card */}
        <section className="relative overflow-hidden rounded-3xl bg-ink p-7 text-white">
          <div className="bg-sunrise absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-40 blur-3xl" />
          <div className="relative flex items-start gap-5">
            <div className="relative">
              <div className="bg-sunrise flex h-20 w-20 items-center justify-center rounded-3xl font-display text-3xl font-semibold">
                {name.charAt(0).toUpperCase()}
              </div>
              <div className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-2xl border-2 border-dashed border-amber bg-ink text-amber">
                ✦
              </div>
            </div>
            <div className="min-w-0">
              <Tag dark>{D.twinTag}</Tag>
              <h2 className="mt-2 font-display text-2xl font-semibold">{creator ? `@${creator.handle}` : D.notCreated}</h2>
              <p className="mt-1 flex items-center gap-2 text-sm text-white/70">
                <span className={`h-2 w-2 rounded-full ${status.dot}`} /> {status.label}
                {twin && <span>· {fmt(D.personaVersion, { n: twin.persona_version })}</span>}
              </p>
            </div>
          </div>
          <div className="relative mt-8">
            <div className="flex justify-between text-sm">
              <span className="text-white/70">{D.setupProgress}</span>
              <span className="font-semibold">{doneCount}/{steps.length}</span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10">
              <div className="bg-sunrise h-full rounded-full" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
            </div>
            {next && (
              <div className="mt-6 flex flex-wrap items-center gap-4 rounded-2xl bg-white/5 p-4">
                <div>
                  <p className="text-xs uppercase tracking-wider text-white/50">{D.nextStep}</p>
                  <p className="font-semibold">{next.title}</p>
                </div>
                {!reviewing ? (
                  <Link href={lp(lang, "/onboarding")} className="bg-sunrise ml-auto rounded-full px-5 py-2.5 text-sm font-bold text-white">
                    {D.continueSetup} →
                  </Link>
                ) : (
                  <span className="ml-auto rounded-full bg-white/10 px-4 py-2 text-sm text-white/70">{t.identity.publishWaiting}</span>
                )}
              </div>
            )}
          </div>
        </section>

        {/* checklist */}
        <section className="rounded-3xl border border-line bg-white p-7">
          <h2 className="font-semibold">{D.pathTitle}</h2>
          <ol className="mt-5 space-y-4">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    s.done ? "bg-mint text-white" : s === next ? "bg-sunrise text-white" : "bg-sand text-ink-soft"
                  }`}
                >
                  {s.done ? "✓" : i + 1}
                </span>
                <div>
                  <p className={`text-sm font-medium ${s.done ? "text-ink-soft line-through" : ""}`}>{s.title}</p>
                  <p className="text-xs text-ink-soft">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {/* stats */}
      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {D.stats.map((st, i) => (
          <Stat key={st.label} icon={["💛", "💬", "⏰", "💸"][i] ?? "✦"} label={st.label} hint={st.hint} />
        ))}
      </div>

      <section className="mt-5 flex flex-wrap items-center gap-4 rounded-3xl border border-dashed border-coral/40 bg-coral/5 p-6">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-coral/15 text-xl">⏻</span>
        <div>
          <p className="font-semibold">{D.killTitle}</p>
          <p className="text-sm text-ink-soft">{D.killBody}</p>
        </div>
        <span className="ml-auto rounded-full border border-coral/30 px-4 py-2 text-sm font-medium text-coral">
          {D.killBadge}
        </span>
      </section>
    </div>
  );
}

function Stat({ icon, label, hint }: { icon: string; label: string; hint: string }) {
  return (
    <div className="rounded-3xl border border-line bg-white p-6">
      <span className="text-xl">{icon}</span>
      <p className="mt-4 text-sm text-ink-soft">{label}</p>
      <p className="mt-1 font-display text-3xl font-semibold">—</p>
      <p className="mt-2 text-xs text-ink-soft">{hint}</p>
    </div>
  );
}

function greeting(t: Dictionary) {
  const h = new Date().getHours();
  const g = t.common.greeting;
  return h < 12 ? g.morning : h < 18 ? g.afternoon : g.evening;
}

function DashboardSkeleton({ label }: { label: string }) {
  return (
    <div className="animate-pulse space-y-5" aria-label={label}>
      <div className="h-12 w-64 rounded-xl bg-sand" />
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="h-72 rounded-3xl bg-sand" />
        <div className="h-72 rounded-3xl bg-sand" />
      </div>
    </div>
  );
}
