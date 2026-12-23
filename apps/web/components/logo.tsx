import Link from "next/link";

/** Two overlapping circles: the creator and their (clearly separate) twin. */
export function Logo({ className = "", dark = false, href = "/" }: { className?: string; dark?: boolean; href?: string }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2 ${className}`} aria-label="TwinMe home">
      <span className="relative inline-block h-7 w-10">
        <span className="bg-sunrise absolute left-0 top-0 h-7 w-7 rounded-full" />
        <span className={`absolute right-0 top-0 h-7 w-7 rounded-full border-2 border-dashed ${dark ? "border-amber bg-white/10" : "border-plum bg-cream/40"}`} />
      </span>
      <span className="font-display text-xl font-semibold tracking-tight">TwinMe</span>
    </Link>
  );
}

export function Tag({ children, dark = false }: { children: React.ReactNode; dark?: boolean }) {
  const tone = dark ? "border-amber/30 bg-amber/15 text-amber" : "border-plum/20 bg-plum/10 text-plum";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${tone}`}>
      <span aria-hidden>✦</span>
      {children}
    </span>
  );
}
