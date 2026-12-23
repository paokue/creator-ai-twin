"use client";
import {
  Banknote, BadgeCheck, ChevronDown, CreditCard, Flag, Heart, Image as ImageIcon, LayoutDashboard, LogOut, Menu, MessagesSquare, PanelLeftClose, PanelLeftOpen, PhoneCall,
  Repeat, ScrollText, ShieldAlert, ShieldCheck, Sparkles, SwatchBook, Star, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { setLanguage, signOut } from "@/app/actions";
import { SIDEBAR_COOKIE } from "@/lib/sidebar-cookie";
import { useAdminI18n } from "./i18n";

type Counts = { reports: number; moderation: number; verifications: number; chats: number };
type Item = { href: string; key: "overview" | "reports" | "moderation" | "verifications" | "fans" | "creators" | "chats" | "ais" | "scenes" | "media" | "calls" | "payments" | "subscriptions" | "earnings" | "audit" | "admins"; icon: LucideIcon };

const GROUPS: { key?: "review" | "people" | "product" | "money" | "system"; items: Item[] }[] = [
  { items: [{ href: "/", key: "overview", icon: LayoutDashboard }] },
  { key: "review", items: [
    { href: "/reports", key: "reports", icon: Flag },
    { href: "/moderation", key: "moderation", icon: ShieldAlert },
    { href: "/verifications", key: "verifications", icon: BadgeCheck },
  ] },
  { key: "people", items: [{ href: "/fans", key: "fans", icon: Heart }, { href: "/creators", key: "creators", icon: Star }] },
  { key: "product", items: [
    { href: "/chats", key: "chats", icon: MessagesSquare },
    { href: "/ais", key: "ais", icon: Sparkles },
    { href: "/scenes", key: "scenes", icon: SwatchBook },
    { href: "/media", key: "media", icon: ImageIcon },
    { href: "/calls", key: "calls", icon: PhoneCall },
  ] },
  { key: "money", items: [
    { href: "/payments", key: "payments", icon: CreditCard },
    { href: "/subscriptions", key: "subscriptions", icon: Repeat },
    { href: "/earnings", key: "earnings", icon: Banknote },
  ] },
  { key: "system", items: [{ href: "/audit", key: "audit", icon: ScrollText }, { href: "/admins", key: "admins", icon: ShieldCheck }] },
];

const saveCollapsed = (on: boolean) => {
  document.cookie = `${SIDEBAR_COOKIE}=${on ? 1 : 0}; path=/; max-age=31536000; samesite=lax`;
};

/** The console frame: side menu (collapses to icons on desktop, a drawer on phones), header and page. */
export function Shell({ name, email, counts, startCollapsed, children }: { name: string; email: string; counts: Counts; startCollapsed: boolean; children: React.ReactNode }) {
  const { t, lang } = useAdminI18n();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [slim, setSlim] = useState(startCollapsed);
  const iconButton = "rounded-lg p-2 text-ink-soft hover:bg-sand hover:text-ink";
  const toggleLabel = slim ? t.nav.expand : t.nav.collapse;

  function toggle() {
    setSlim(!slim);
    saveCollapsed(!slim);
  }

  return (
    <div className="min-h-screen lg:flex">
      <aside id="side" className={`${open ? "block" : "hidden"} fixed inset-x-0 bottom-0 top-16 z-20 overflow-y-auto overflow-x-hidden bg-white lg:sticky lg:top-0 lg:block lg:h-screen lg:shrink-0 lg:border-r lg:border-line lg:transition-[width] lg:duration-200 motion-reduce:transition-none ${slim ? "lg:w-[72px]" : "lg:w-60"}`}>
        <div className={`hidden h-16 items-center lg:flex ${slim ? "justify-center" : "px-5"}`}><Brand name={t.brand} slim={slim} /></div>
        <nav aria-label={t.nav.menu} className="px-3 py-2">
          {GROUPS.map((g, i) => (
            <div key={g.key ?? i} className={`mb-3 ${slim && g.key ? "lg:border-t lg:border-line lg:pt-3" : ""}`}>
              {g.key && <p className={`whitespace-nowrap px-3 pb-1 text-[13px] font-semibold text-ink-soft ${slim ? "lg:sr-only" : ""}`}>{t.nav.groups[g.key]}</p>}
              {g.items.map(({ href, key, icon: Icon }) => {
                const on = href === "/" ? path === "/" : path.startsWith(href);
                const count = key in counts ? counts[key as keyof Counts] : 0;
                return (
                  <Link key={key} href={href} onClick={() => setOpen(false)} aria-current={on ? "page" : undefined} title={slim ? t.nav[key] : undefined}
                    className={`relative flex items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2 font-medium ${slim ? "lg:h-10 lg:justify-center lg:px-0" : ""} ${on ? "bg-[#ffeae5] font-semibold text-coral-deep" : "text-ink-soft hover:bg-canvas hover:text-ink"}`}>
                    <Icon size={18} aria-hidden className="shrink-0" />
                    <span className={`flex-1 ${slim ? "lg:sr-only" : ""}`}>{t.nav[key]}</span>
                    {count > 0 && (
                      <span className={`min-w-6 rounded-full bg-coral-deep px-1.5 text-center text-[13px] font-bold tabular-nums text-white ${slim ? "lg:absolute lg:right-0 lg:top-0 lg:min-w-[18px] lg:px-1 lg:text-[11px] lg:leading-[18px]" : ""}`}>
                        {count > 99 ? "99+" : count}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white px-4 sm:px-6">
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="side" aria-label={t.nav.menu} className={`${iconButton} lg:hidden`}>
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
          <button type="button" onClick={toggle} aria-expanded={!slim} aria-controls="side" aria-label={toggleLabel} title={toggleLabel} className={`${iconButton} hidden lg:block`}>
            {slim ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
          </button>
          <span className="flex lg:hidden"><Brand name={t.brand} slim="phone" /></span>
          <div className="ml-auto flex items-center gap-2 sm:gap-4">
            <LanguageSwitch lang={lang} />
            <ProfileMenu name={name} email={email} />
          </div>
        </header>
        <main className="px-4 py-6 sm:px-8 sm:py-8"><div className="mx-auto max-w-6xl">{children}</div></main>
      </div>
    </div>
  );
}

/** Avatar button; its menu is a native popover, so Esc and clicking outside close it. */
function ProfileMenu({ name, email }: { name: string; email: string }) {
  const { t, cancel, signOut: signOutLabel } = useAdminI18n();
  const [pending, start] = useTransition();
  const menu = useRef<HTMLDivElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const initial = [...name][0]?.toUpperCase();

  return (
    <>
      <button type="button" popoverTarget="account" aria-label={`${t.nav.account}: ${name}`} className="flex items-center gap-2.5 rounded-xl p-1 hover:bg-sand sm:pr-2">
        <Avatar initial={initial} />
        <span className="hidden max-w-40 truncate font-semibold sm:block">{name}</span>
        <ChevronDown size={16} aria-hidden className="hidden text-ink-soft sm:block" />
      </button>
      <div ref={menu} id="account" popover="auto" className="fixed inset-auto right-4 top-[60px] w-64 rounded-2xl bg-white p-2 text-ink shadow-[0_8px_30px_rgb(29_22_38/0.14)] sm:right-6">
        <div className="flex items-center gap-3 px-2 py-2">
          <Avatar initial={initial} />
          <div className="min-w-0">
            <p className="truncate font-semibold">{name}</p>
            <p className="truncate text-[13px] text-ink-soft">{email}</p>
          </div>
        </div>
        <button type="button" onClick={() => { menu.current?.hidePopover(); confirm.current?.showModal(); }}
          className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 font-semibold text-danger hover:bg-canvas">
          <LogOut size={18} aria-hidden />{signOutLabel}
        </button>
      </div>
      <dialog ref={confirm} aria-labelledby="so" className="w-[min(360px,calc(100vw-32px))] rounded-3xl bg-white p-6 text-center text-ink">
        <h2 id="so" className="text-lg font-bold">{t.login.signOutTitle}</h2>
        <p className="mt-1.5 text-ink-soft">{t.login.signOutBody}</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => confirm.current?.close()} className="rounded-xl bg-sand py-2.5 font-semibold hover:bg-line">{cancel}</button>
          <button type="button" disabled={pending} onClick={() => start(async () => { await signOut(); })} className="rounded-xl bg-danger py-2.5 font-semibold text-white disabled:opacity-70">
            {pending ? t.common.working : signOutLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}

function Avatar({ initial }: { initial?: string }) {
  return <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#ffeae5] font-bold text-coral-deep">{initial}</span>;
}

/** slim: the mark only, always (true) or just on narrow phones ("phone"). */
export function Brand({ name, slim }: { name: string; slim?: boolean | "phone" }) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap font-bold tracking-tight">
      <span aria-hidden className="relative inline-block h-5 w-8 shrink-0">
        <span className="absolute left-0 top-0 size-5 rounded-full bg-gradient-to-br from-coral to-amber" />
        <span className="absolute right-0 top-0 size-5 rounded-full border-2 border-dashed border-[#5b3b8c]" />
      </span>
      <span className={slim === true ? "sr-only" : slim ? "max-sm:sr-only" : undefined}>{name}</span>
    </span>
  );
}

export function LanguageSwitch({ lang }: { lang: string }) {
  const [pending, start] = useTransition();
  return (
    <span className={`inline-flex rounded-lg bg-sand p-0.5 text-sm font-semibold ${pending ? "opacity-60" : ""}`}>
      {(["en", "ko"] as const).map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={l === lang} onClick={() => start(() => setLanguage(l))}
          className={`rounded-md px-2 py-1 ${l === lang ? "bg-white" : "text-ink-soft"}`}>
          {l === "en" ? "EN" : "한국어"}
        </button>
      ))}
    </span>
  );
}
