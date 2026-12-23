"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/components/i18n-provider";

const ITEMS = [
  { key: "overview", icon: "◎", path: "/dashboard" },
  { key: "twin", icon: "✦", path: "/identity" },
  { key: "persona", icon: "✎" },
  { key: "earnings", icon: "◈" },
  { key: "settings", icon: "⚙" },
] as const;

export function DashboardNav({ compact }: { compact?: boolean }) {
  const { t, lp } = useI18n();
  const D = t.dashboard;
  const path = usePathname();
  if (compact) {
    return (
      <nav className="flex gap-1">
        {ITEMS.map((n) => "path" in n && (
          <Link key={n.key} href={lp(n.path)} aria-current={path === lp(n.path) ? "page" : undefined} className={`whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium ${path === lp(n.path) ? "bg-ink text-white" : "text-ink-soft"}`}>
            {D.nav[n.key]}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav className="mt-10 flex flex-col gap-1">
      {ITEMS.map((n) => {
        const row = "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium";
        if (!("path" in n)) {
          return (
            <span key={n.key} className={`${row} text-ink-soft`}>
              <span>{n.icon}</span>
              {D.nav[n.key]}
              <span className="ml-auto rounded-full bg-sand px-2 text-[10px] uppercase">{D.soon}</span>
            </span>
          );
        }
        const active = path === lp(n.path);
        return (
          <Link key={n.key} href={lp(n.path)} aria-current={active ? "page" : undefined} className={`${row} ${active ? "bg-ink text-white" : "text-ink-soft hover:bg-sand"}`}>
            <span className={active ? "text-amber" : ""}>{n.icon}</span>
            {D.nav[n.key]}
          </Link>
        );
      })}
    </nav>
  );
}
