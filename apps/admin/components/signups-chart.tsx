"use client";
import { useState } from "react";

type Day = { key: string; short: string; long: string; count: number };

/** One bar per day. Hover or focus a day for the exact number; the table holds the same data. */
export function SignupsChart({ days, dayHead, countHead, tableLabel }: { days: Day[]; dayHead: string; countHead: string; tableLabel: string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.count));
  const top = max <= 4 ? max : Math.ceil(max / 5) * 5;
  const a = active === null ? null : days[active]!;
  return (
    <div>
      <p aria-live="polite" className="h-6 text-sm text-ink-soft">{a && <><b className="text-ink tabular-nums">{a.count}</b> · {a.long}</>}</p>
      <div className="relative h-40 border-b border-[#cfc5b8]" onMouseLeave={() => setActive(null)}>
        <div aria-hidden className="absolute inset-x-0 top-0 border-t border-line"><span className="absolute right-0 top-0.5 text-xs tabular-nums text-ink-soft">{top}</span></div>
        <div className="absolute inset-0 flex">
          {days.map((d, i) => (
            <button key={d.key} type="button" aria-label={`${d.long}: ${d.count}`} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
              className="flex h-full flex-1 cursor-default items-end justify-center">
              <span className={`w-full max-w-6 rounded-t bg-chart transition-opacity ${active !== null && active !== i ? "opacity-45" : ""}`} style={{ height: `${(d.count / top) * 88}%`, marginInline: 2 }} />
            </button>
          ))}
        </div>
      </div>
      <div aria-hidden className="mt-1.5 flex text-xs text-ink-soft">
        {days.map((d, i) => <span key={d.key} className="flex-1 whitespace-nowrap text-center">{(days.length - 1 - i) % 3 === 0 ? d.short : ""}</span>)}
      </div>
      <details className="mt-4 text-sm">
        <summary className="w-fit font-semibold text-ink-soft">{tableLabel}</summary>
        <table className="mt-2 w-full max-w-xs text-left">
          <thead className="text-ink-soft"><tr><th scope="col" className="py-1 font-semibold">{dayHead}</th><th scope="col" className="py-1 text-right font-semibold">{countHead}</th></tr></thead>
          <tbody>{days.map((d) => <tr key={d.key} className="border-t border-line"><td className="py-1">{d.long}</td><td className="py-1 text-right tabular-nums">{d.count}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
