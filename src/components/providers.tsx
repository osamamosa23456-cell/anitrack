"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import type { EntryPatch, EntryStatus, EntryWithMedia, Profile } from "@/lib/types";
import { CheckCircle2, AlertTriangle, X } from "lucide-react";

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------
type Toast = { id: number; text: string; kind: "ok" | "error" };
const ToastCtx = createContext<(text: string, kind?: Toast["kind"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

function ToastHost({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: number) => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto flex max-w-md animate-fade-up items-center gap-3 rounded-xl border border-line bg-surface/95 px-4 py-3 text-sm shadow-2xl backdrop-blur">
          {t.kind === "ok" ? <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" /> : <AlertTriangle className="h-4 w-4 shrink-0 text-accent" />}
          <span>{t.text}</span>
          <button onClick={() => dismiss(t.id)} className="text-muted hover:text-fg" aria-label="Dismiss"><X className="h-4 w-4" /></button>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tracker store: one source of truth for the user's list across all pages.
// ---------------------------------------------------------------------------
interface TrackerApi {
  entries: EntryWithMedia[];
  loading: boolean;
  error: string | null;
  byMedia: Map<number, EntryWithMedia>;
  reload: () => Promise<void>;
  add: (anilistId: number, status: EntryStatus, extra?: EntryPatch) => Promise<EntryWithMedia | null>;
  update: (id: string, patch: EntryPatch) => Promise<EntryWithMedia | null>;
  increment: (id: string, by?: number) => Promise<void>;
  remove: (id: string) => Promise<boolean>;
  rematch: (id: string, anilistId: number) => Promise<void>;
  version: number;
}
const TrackerCtx = createContext<TrackerApi | null>(null);
export function useTracker() {
  const c = useContext(TrackerCtx);
  if (!c) throw new Error("useTracker outside provider");
  return c;
}

interface ProfileApi { profile: Profile | null; email: string | null; reload: () => Promise<void>; save: (p: Partial<Profile>) => Promise<void> }
const ProfileCtx = createContext<ProfileApi | null>(null);
export function useProfile() {
  const c = useContext(ProfileCtx);
  if (!c) throw new Error("useProfile outside provider");
  return c;
}

export function setThemeClass(theme: "dark" | "light") {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try { localStorage.setItem("theme", theme); } catch {}
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const toast = useCallback((text: string, kind: Toast["kind"] = "ok") => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-2), { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const [entries, setEntries] = useState<EntryWithMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const reload = useCallback(async () => {
    try {
      const d = await api<{ entries: EntryWithMedia[] }>("/api/tracker");
      setEntries(d.entries);
      setError(null);
      setVersion((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const replace = (e: EntryWithMedia) => {
    setEntries((list) => [e, ...list.filter((x) => x.id !== e.id)]);
    setVersion((v) => v + 1);
  };

  const tracker = useMemo<TrackerApi>(() => ({
    entries, loading, error, version, reload,
    byMedia: new Map(entries.filter((e) => e.anilist_id).map((e) => [e.anilist_id!, e])),
    add: async (anilistId, status, extra) => {
      try {
        const { entry } = await api<{ entry: EntryWithMedia }>("/api/tracker", { method: "POST", json: { anilist_id: anilistId, status, ...extra } });
        replace(entry);
        toast(`Added “${entry.media?.title ?? entry.title}”`);
        return entry;
      } catch (e) { toast((e as Error).message, "error"); return null; }
    },
    update: async (id, patch) => {
      try {
        const { entry, autoCompleted } = await api<{ entry: EntryWithMedia; autoCompleted: boolean }>(`/api/tracker/${id}`, { method: "PATCH", json: patch });
        replace(entry);
        if (autoCompleted) toast(`🎉 Completed “${entry.media?.title ?? entry.title}”`);
        return entry;
      } catch (e) { toast((e as Error).message, "error"); return null; }
    },
    increment: async (id, by = 1) => {
      const prev = entries.find((e) => e.id === id);
      if (prev) setEntries((l) => l.map((e) => (e.id === id ? { ...e, progress: Math.min(e.progress + by, e.media?.episodes ?? Infinity) } : e)));
      try {
        const { entry, autoCompleted } = await api<{ entry: EntryWithMedia; autoCompleted: boolean }>(`/api/tracker/${id}`, { method: "PATCH", json: { op: "increment", by } });
        replace(entry);
        if (autoCompleted) toast(`🎉 Completed “${entry.media?.title ?? entry.title}”`);
      } catch (e) {
        if (prev) replace(prev);
        toast((e as Error).message, "error");
      }
    },
    remove: async (id) => {
      try {
        await api(`/api/tracker/${id}`, { method: "DELETE" });
        setEntries((l) => l.filter((e) => e.id !== id));
        setVersion((v) => v + 1);
        toast("Removed from your list");
        return true;
      } catch (e) { toast((e as Error).message, "error"); return false; }
    },
    rematch: async (id, anilistId) => {
      try {
        const { entry } = await api<{ entry: EntryWithMedia }>(`/api/tracker/${id}/rematch`, { method: "POST", json: { anilist_id: anilistId } });
        replace(entry);
        toast("Match updated");
      } catch (e) { toast((e as Error).message, "error"); }
    },
  }), [entries, loading, error, version, reload, toast]);

  // Profile
  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const loadProfile = useCallback(async () => {
    try {
      const d = await api<{ profile: Profile; email: string }>("/api/profile");
      setProfile(d.profile);
      setEmail(d.email);
      setThemeClass(d.profile.theme);
    } catch {}
  }, []);
  useEffect(() => { loadProfile(); }, [loadProfile]);
  const profileApi = useMemo<ProfileApi>(() => ({
    profile, email, reload: loadProfile,
    save: async (p) => {
      if (p.theme) setThemeClass(p.theme);
      try {
        const d = await api<{ profile: Profile }>("/api/profile", { method: "PATCH", json: p });
        setProfile(d.profile);
        toast("Saved");
      } catch (e) { toast((e as Error).message, "error"); }
    },
  }), [profile, email, loadProfile, toast]);

  return (
    <ToastCtx.Provider value={toast}>
      <ProfileCtx.Provider value={profileApi}>
        <TrackerCtx.Provider value={tracker}>
          {children}
          <ToastHost toasts={toasts} dismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
        </TrackerCtx.Provider>
      </ProfileCtx.Provider>
    </ToastCtx.Provider>
  );
}
