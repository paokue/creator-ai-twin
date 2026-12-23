import { DISCLOSURE, getDictionary, type Locale } from "@twinme/shared";

/** Illustrative fan chat. Looks like the real chat: no AI labels except the chip on photos (spec 12.3). */
export function PhoneMock({ lang }: { lang: Locale }) {
  const d = DISCLOSURE[lang];
  const t = getDictionary(lang);
  const name = t.demo.creator;
  const p = t.landing.phone;
  return (
    <div className="relative mx-auto w-[300px] max-w-full rounded-[2.6rem] border-[10px] border-ink bg-white shadow-[0_40px_80px_-30px_rgba(91,59,140,0.55)]">
      <div className="absolute left-1/2 top-2 h-5 w-24 -translate-x-1/2 rounded-full bg-ink" />
      <div className="flex items-center gap-3 border-b border-line px-4 pb-3 pt-9">
        <div className="bg-sunrise flex h-10 w-10 items-center justify-center rounded-full font-display text-lg font-semibold text-white">
          {name.charAt(0)}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold">{name}</p>
        </div>
      </div>

      <div className="flex h-[470px] flex-col gap-2.5 overflow-hidden bg-cream/60 px-3 py-4 text-[13px] leading-snug [&>*]:shrink-0">
        <Bubble side="fan">{p.fan1}</Bubble>
        <Bubble side="twin">{p.twin1}</Bubble>
        <div className="max-w-[78%] self-start overflow-hidden rounded-2xl rounded-bl-md border border-line bg-white">
          <div className="relative h-28 bg-[linear-gradient(135deg,#ffd9b8,#ffb07a_45%,#c98b6a)]">
            <span className="absolute left-3 top-6 text-3xl">☕</span>
            <span className="absolute bottom-3 right-4 text-2xl">📚</span>
            <span className="absolute bottom-2 left-2 rounded-full bg-ink/70 px-1.5 py-0.5 text-[9px] font-semibold text-white">
              {d.imageBadge}
            </span>
          </div>
          <p className="px-3 py-2">{p.photoCaption}</p>
        </div>
        <Bubble side="fan">{p.fan2}</Bubble>
        <div className="flex gap-1 self-start rounded-2xl rounded-bl-md bg-white px-3 py-3 shadow-sm">
          <span className="typing-dot h-1.5 w-1.5 rounded-full bg-ink-soft" />
          <span className="typing-dot h-1.5 w-1.5 rounded-full bg-ink-soft [animation-delay:150ms]" />
          <span className="typing-dot h-1.5 w-1.5 rounded-full bg-ink-soft [animation-delay:300ms]" />
        </div>
      </div>
    </div>
  );
}

function Bubble({ side, children }: { side: "fan" | "twin"; children: React.ReactNode }) {
  return side === "fan" ? (
    <p className="max-w-[78%] self-end rounded-2xl rounded-br-md bg-ink px-3 py-2 text-white">{children}</p>
  ) : (
    <p className="max-w-[78%] self-start rounded-2xl rounded-bl-md bg-white px-3 py-2 shadow-sm">{children}</p>
  );
}
