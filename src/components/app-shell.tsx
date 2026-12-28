"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BarChart3, Bot, CalendarClock, CalendarDays, Compass, Home, LibraryBig, LogOut, Menu, Moon, Search, Settings, Sparkles, Sun, X,
} from "lucide-react";
import { BRAND } from "@/lib/brand";
import { api } from "@/lib/client/api";
import { createClient } from "@/lib/supabase/client";
import { cn, Spinner } from "./ui";
import { useProfile, useTracker } from "./providers";

export const NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/my-anime", label: "My Anime", icon: LibraryBig },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/recommendations", label: "For You", icon: Sparkles },
  { href: "/seasonal", label: "Seasonal", icon: CalendarDays },
  { href: "/schedule", label: "Airing Schedule", icon: CalendarClock },
  { href: "/stats", label: "Statistics", icon: BarChart3 },
  { href: "/ask", label: "Ask AI", icon: Bot },
  { href: "/settings", label: "Profile & Settings", icon: Settings },
];
const MOBILE = ["/", "/my-anime", "/discover", "/ask"];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5", className)}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent font-display text-sm font-extrabold text-accent-fg shadow-[0_6px_20px_-6px_rgb(var(--accent)/.9)]">
        {BRAND.short}
      </span>
      <span className="font-display text-lg font-bold tracking-tight">{BRAND.name}</span>
    </Link>
  );
}

function ThemeToggle() {
  const { profile, save } = useProfile();
  const [dark, setDark] = useState(true);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), [profile]);
  return (
    <button
      className="btn-ghost p-2"
      aria-label="Toggle theme"
      onClick={() => {
        const next = dark ? "light" : "dark";
        setDark(!dark);
        save({ theme: next });
      }}
    >
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form
      className="relative w-full max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim()) router.push(`/discover?q=${encodeURIComponent(q.trim())}`);
      }}
    >
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input className="input pl-9" placeholder="Search anime, then filter…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search anime" />
    </form>
  );
}

/** Runs the first-time history import and finishes matching titles to AniList. */
function ImportRunner() {
  const { profile, reload: reloadProfile } = useProfile();
  const { entries, reload } = useTracker();
  const [state, setState] = useState<{ remaining: number; error?: string } | null>(null);
  const running = useRef(false);
  const pending = entries.filter((e) => e.match_state === "pending").length;

  useEffect(() => {
    if (!profile || running.current) return;
    if (profile.imported_at && pending === 0) return;
    running.current = true;
    (async () => {
      try {
        if (!profile.imported_at) {
          await api("/api/import", { method: "POST" });
          await Promise.all([reload(), reloadProfile()]);
        }
        let remaining = Infinity;
        let failures = 0;
        while (remaining > 0 && failures < 5) {
          const r = await api<{ remaining: number; results: { state: string }[] }>("/api/import/resolve", { method: "POST" });
          remaining = r.remaining;
          setState({ remaining });
          if (r.results.some((x) => x.state.startsWith("error"))) {
            failures++;
            await new Promise((res) => setTimeout(res, 4000 * failures));
          }
          await reload();
        }
        setState(remaining > 0 ? { remaining, error: "AniList is busy. Matching will resume next time you open the app." } : null);
      } catch (e) {
        setState({ remaining: pending, error: (e as Error).message });
      } finally {
        running.current = false;
      }
    })();
  }, [profile, pending, reload, reloadProfile]);

  if (!state && !(profile && !profile.imported_at)) return null;
  return (
    <div className="mb-6 flex items-center gap-3 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm">
      {!state?.error && <Spinner className="text-accent" />}
      <span>
        {state?.error
          ? state.error
          : `Importing your anime history and matching titles to AniList… ${state ? `${state.remaining} left` : ""}`}
      </span>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [more, setMore] = useState(false);
  const { profile, email } = useProfile();
  useEffect(() => setMore(false), [path]);

  // Keep airing shows' episode counts fresh (cheap; runs once per session).
  useEffect(() => {
    if (sessionStorage.getItem("mediaRefreshed")) return;
    sessionStorage.setItem("mediaRefreshed", "1");
    api("/api/media/refresh", { method: "POST" }).catch(() => {});
  }, []);

  const signOut = async () => {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const isChat = path.startsWith("/ask");

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-surface/60 px-4 py-5 backdrop-blur lg:flex">
        <Logo className="mb-8 px-2" />
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                isActive(path, href) ? "bg-accent/10 text-accent" : "text-muted hover:bg-raised hover:text-fg",
              )}
            >
              <Icon className="h-[18px] w-[18px]" />
              {label}
              {href === "/ask" && <span className="ml-auto rounded-md bg-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-accent">AI</span>}
            </Link>
          ))}
        </nav>
        <div className="mt-4 border-t border-line pt-4">
          <p className="truncate px-2 text-xs text-muted">{profile?.display_name || email}</p>
          <button onClick={signOut} className="btn-ghost mt-1 w-full justify-start text-muted"><LogOut className="h-4 w-4" />Sign out</button>
        </div>
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-20 border-b border-line bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Logo className="lg:hidden" />
          <div className="hidden flex-1 sm:block"><GlobalSearch /></div>
          <div className="ml-auto flex items-center gap-1">
            <Link href="/discover" className="btn-ghost p-2 sm:hidden" aria-label="Search"><Search className="h-5 w-5" /></Link>
            <ThemeToggle />
            <Link href="/ask" className="btn-primary hidden py-1.5 sm:inline-flex"><Bot className="h-4 w-4" />Ask AI</Link>
          </div>
        </div>
      </header>

      <main className={cn("mx-auto max-w-7xl px-4 sm:px-6", isChat ? "pb-0 pt-0" : "pb-28 pt-6 lg:pb-12")}>
        {!isChat && <ImportRunner />}
        {children}
      </main>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV.filter((n) => MOBILE.includes(n.href)).map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold", isActive(path, href) ? "text-accent" : "text-muted")}>
              <Icon className="h-5 w-5" />
              {label === "My Anime" ? "My List" : label}
            </Link>
          ))}
          <button onClick={() => setMore(true)} className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold", more ? "text-accent" : "text-muted")}>
            <Menu className="h-5 w-5" />More
          </button>
        </div>
      </nav>

      {more && (
        <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden" onClick={() => setMore(false)}>
          <div className="absolute inset-x-0 bottom-0 animate-fade-up rounded-t-2xl border-t border-line bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <span className="font-display font-bold">Menu</span>
              <button className="btn-ghost p-1.5" onClick={() => setMore(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NAV.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} className={cn("flex items-center gap-3 rounded-xl border border-line px-3 py-3 text-sm font-semibold", isActive(path, href) && "border-accent/50 text-accent")}>
                  <Icon className="h-5 w-5" />{label}
                </Link>
              ))}
            </div>
            <button onClick={signOut} className="btn-outline mt-3 w-full"><LogOut className="h-4 w-4" />Sign out</button>
          </div>
        </div>
      )}
    </div>
  );
}
