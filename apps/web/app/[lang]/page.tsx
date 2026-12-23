import Link from "next/link";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Logo, Tag } from "@/components/logo";
import { PhoneMock } from "@/components/phone-mock";
import { getI18n, lp } from "@/lib/i18n";

const FEATURE_STYLE = [
  { icon: "💬", tint: "bg-coral/15" },
  { icon: "🎙️", tint: "bg-plum/15" },
  { icon: "⏰", tint: "bg-amber/25" },
  { icon: "📸", tint: "bg-mint/15" },
  { icon: "🎛️", tint: "bg-coral/15" },
  { icon: "💸", tint: "bg-plum/15" },
];

export default async function Home() {
  const { lang, t } = await getI18n();
  const L = t.landing;

  return (
    <div className="flex flex-1 flex-col">
      {/* nav */}
      <header className="sticky top-0 z-20 border-b border-line/60 bg-cream/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-5 py-4 sm:px-6">
          <Logo href={lp(lang)} />
          <nav className="ml-6 hidden gap-6 text-sm text-ink-soft md:flex">
            <a href="#features" className="hover:text-ink">{t.nav.features}</a>
            <a href="#how" className="hover:text-ink">{t.nav.how}</a>
            <a href="#trust" className="hover:text-ink">{t.nav.trust}</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitcher />
            <Link href={lp(lang, "/login")} className="hidden rounded-full px-4 py-2 text-sm font-medium hover:bg-sand sm:inline-block">
              {t.common.signIn}
            </Link>
            <Link href={lp(lang, "/signup")} className="hidden rounded-full bg-ink px-4 py-2 text-sm font-medium text-white transition hover:bg-plum sm:inline-block">
              {t.nav.createTwin}
            </Link>
          </div>
        </div>
      </header>

      {/* hero */}
      <section className="relative overflow-hidden">
        <div className="grain absolute inset-0 opacity-60" />
        <div className="bg-sunrise absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full opacity-25 blur-3xl" />
        <div className="absolute -bottom-40 -left-40 h-[420px] w-[420px] rounded-full bg-plum opacity-15 blur-3xl" />

        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-6 pb-24 pt-16 md:grid-cols-[1.1fr_1fr] md:pt-24">
          <div className="animate-rise">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white/70 px-3 py-1 text-xs font-medium text-ink-soft">
              <span className="h-1.5 w-1.5 rounded-full bg-mint" /> {L.badge}
            </span>
            <h1 className="mt-6 font-display text-[2.6rem] font-semibold leading-[1.1] tracking-tight sm:text-5xl md:text-7xl">
              {L.heroTitle} <span className="text-sunrise italic">{L.heroAccent}</span>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-ink-soft">{L.heroBody}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href={lp(lang, "/signup")} className="bg-sunrise rounded-full px-6 py-3 font-semibold text-white shadow-lg shadow-coral/30 transition hover:scale-[1.02]">
                {L.ctaPrimary}
              </Link>
              <a href="#how" className="rounded-full border border-ink/15 bg-white/60 px-6 py-3 font-medium hover:bg-white">
                {L.ctaSecondary}
              </a>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-soft">
              {L.checks.map((c) => (
                <span key={c}>✓ {c}</span>
              ))}
            </div>
          </div>

          <div className="relative animate-rise [animation-delay:150ms]">
            <div className="animate-float">
              <PhoneMock lang={lang} />
            </div>
            <FloatCard className="-left-2 top-16 md:-left-10" icon="⏰" title={L.floatMorning.title} sub={L.floatMorning.sub} />
            <FloatCard className="-right-2 bottom-24 md:-right-8" icon="💌" title={L.floatVoice.title} sub={L.floatVoice.sub} />
          </div>
        </div>
      </section>

      {/* features */}
      <section id="features" className="mx-auto w-full max-w-6xl px-6 py-24">
        <p className="text-sm font-semibold uppercase tracking-widest text-coral">{L.featuresKicker}</p>
        <h2 className="mt-3 max-w-2xl font-display text-4xl font-semibold tracking-tight md:text-5xl">{L.featuresTitle}</h2>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {L.features.map((f, i) => (
            <div key={f.title} className="group rounded-3xl border border-line bg-white p-6 transition hover:-translate-y-1 hover:shadow-xl hover:shadow-plum/10">
              <span className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl text-2xl ${FEATURE_STYLE[i]?.tint}`}>
                {FEATURE_STYLE[i]?.icon}
              </span>
              <h3 className="mt-5 text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* how it works */}
      <section id="how" className="border-y border-line bg-sand/60">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-sm font-semibold uppercase tracking-widest text-coral">{L.howKicker}</p>
          <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight md:text-5xl">{L.howTitle}</h2>
          <ol className="mt-12 grid gap-6 md:grid-cols-4">
            {L.steps.map((s, i) => (
              <li key={s.title} className="relative rounded-3xl bg-white p-6">
                <span className="text-sunrise font-display text-4xl font-semibold">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="mt-4 font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* trust */}
      <section id="trust" className="bg-ink text-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-6 py-24 md:grid-cols-[1fr_1.3fr]">
          <div>
            <Tag dark>{L.trustTag}</Tag>
            <h2 className="mt-5 font-display text-4xl font-semibold leading-tight tracking-tight md:text-5xl">
              {L.trustTitle} <span className="text-sunrise italic">{L.trustAccent}</span>
            </h2>
            <p className="mt-5 text-white/70">{L.trustBody}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {L.trust.map((x) => (
              <div key={x.title} className="rounded-3xl border border-white/10 bg-white/5 p-6">
                <span className="text-amber">✦</span>
                <h3 className="mt-3 font-semibold">{x.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/65">{x.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto w-full max-w-6xl px-6 py-24">
        <div className="bg-sunrise relative overflow-hidden rounded-[2.5rem] px-8 py-16 text-center text-white md:px-16">
          <div className="grain absolute inset-0 opacity-30" />
          <h2 className="relative font-display text-4xl font-semibold tracking-tight md:text-5xl">{L.ctaTitle}</h2>
          <p className="relative mx-auto mt-4 max-w-md text-white/85">{L.ctaBody}</p>
          <Link href={lp(lang, "/signup")} className="relative mt-8 inline-block rounded-full bg-ink px-7 py-3 font-semibold transition hover:bg-plum">
            {L.ctaButton}
          </Link>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-6 py-8 text-sm text-ink-soft">
          <Logo href={lp(lang)} />
          <span className="ml-auto">{L.footer}</span>
        </div>
      </footer>
    </div>
  );
}

function FloatCard({ className, icon, title, sub }: { className: string; icon: string; title: string; sub: string }) {
  return (
    <div className={`absolute hidden items-center gap-3 rounded-2xl border border-line bg-white/90 px-4 py-3 shadow-xl backdrop-blur sm:flex ${className}`}>
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sand text-lg">{icon}</span>
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs text-ink-soft">{sub}</span>
      </span>
    </div>
  );
}
