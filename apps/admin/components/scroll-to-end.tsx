"use client";
import { useEffect, useRef } from "react";

/** A thread that opens at the newest message and jumps there when one is added (`watch` = newest id). */
export function ScrollToEnd({ watch, label, children }: { watch?: string; label: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const end = () => el.scrollTo({ top: el.scrollHeight });
    end();
    // Photos add height once loaded.
    el.addEventListener("load", end, { capture: true });
    const stop = setTimeout(() => el.removeEventListener("load", end, { capture: true }), 4000);
    return () => {
      clearTimeout(stop);
      el.removeEventListener("load", end, { capture: true });
    };
  }, [watch]);
  return <div ref={box} tabIndex={0} role="region" aria-label={label} className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">{children}</div>;
}
