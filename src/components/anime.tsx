"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Heart, Minus, Plus, Search, Star, Trash2 } from "lucide-react";
import type { MediaCard } from "@/lib/anilist";
import { ALL_STATUSES, LIST_STATUSES, STATUS_LABEL, type EntryPatch, type EntryStatus, type EntryWithMedia } from "@/lib/types";
import { api, useDebounced } from "@/lib/client/api";
import { useProfile, useTracker } from "./providers";
import { cn, Modal, ProgressBar, Spinner, StatusBadge } from "./ui";

export const titleOf = (m: Pick<MediaCard, "title">, lang: "english" | "romaji" = "english") =>
  (lang === "english" ? m.title.english || m.title.romaji : m.title.romaji || m.title.english) || m.title.native || "Untitled";

export const SEASON_LABEL: Record<string, string> = { WINTER: "Winter", SPRING: "Spring", SUMMER: "Summer", FALL: "Fall" };
export const FORMAT_LABEL: Record<string, string> = { TV: "TV", TV_SHORT: "TV Short", MOVIE: "Movie", SPECIAL: "Special", OVA: "OVA", ONA: "ONA", MUSIC: "Music", MANGA: "Manga", NOVEL: "Novel", ONE_SHOT: "One shot" };
export const mediaHref = (m: Pick<MediaCard, "id" | "type">) => `/${m.type === "MANGA" ? "manga" : "anime"}/${m.id}`;
export const MEDIA_STATUS_LABEL: Record<string, string> = { FINISHED: "Finished", RELEASING: "Airing", NOT_YET_RELEASED: "Upcoming", CANCELLED: "Cancelled", HIATUS: "Hiatus" };

export function Cover({ src, alt, color, className }: { src?: string | null; alt: string; color?: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={cn("relative overflow-hidden bg-raised", className)} style={{ backgroundColor: color ?? undefined }}>
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      ) : (
        <div className="grid h-full w-full place-items-center p-2 text-center text-xs font-semibold text-muted">{alt}</div>
      )}
    </div>
  );
}

/** Dropdown to add a title to the list or change its status. */
export function StatusMenu({ media, compact, className }: { media: Pick<MediaCard, "id"> & { title?: MediaCard["title"] }; compact?: boolean; className?: string }) {
  const { byMedia, add, update } = useTracker();
  const entry = byMedia.get(media.id);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const choose = async (s: EntryStatus) => {
    setOpen(false);
    setBusy(true);
    if (entry) await update(entry.id, { status: s });
    else await add(media.id, s);
    setBusy(false);
  };
  const options: EntryStatus[] = [...LIST_STATUSES, "NOT_INTERESTED"];
  return (
    <div ref={ref} className={className?.includes("absolute") ? className : cn("relative", className)} onClick={(e) => e.preventDefault()}>
      <button
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((o) => !o); }}
        className={cn(compact ? "grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white backdrop-blur hover:bg-accent" : entry ? "btn-outline" : "btn-primary")}
        aria-label={entry ? `Change status (${STATUS_LABEL[entry.status]})` : "Add to list"}
      >
        {busy ? <Spinner /> : compact ? (entry ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />) : (
          <>{entry ? STATUS_LABEL[entry.status] : <><Plus className="h-4 w-4" />Add to list</>}<ChevronDown className="h-4 w-4" /></>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-1 w-48 animate-fade-up overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-2xl" onClick={(e) => e.stopPropagation()}>
          {options.map((s) => (
            <button key={s} onClick={(e) => { e.preventDefault(); choose(s); }} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-raised">
              {STATUS_LABEL[s]}
              {entry?.status === s && <Check className="h-4 w-4 text-accent" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function AnimeCard({ media, rank, footer }: { media: MediaCard; rank?: number; footer?: React.ReactNode }) {
  const { byMedia } = useTracker();
  const { profile } = useProfile();
  const entry = byMedia.get(media.id);
  const title = titleOf(media, profile?.title_language);
  return (
    <Link href={mediaHref(media)} className="group block animate-fade-up">
      <div className="relative">
        <Cover src={media.coverImage?.extraLarge ?? media.coverImage?.large} alt={title} color={media.coverImage?.color} className="aspect-[3/4] rounded-xl ring-1 ring-line transition duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_18px_40px_-18px_rgb(var(--accent)/.6)]" />
        {rank && <span className="absolute left-2 top-2 rounded-lg bg-black/75 px-2 py-0.5 font-display text-xs font-bold text-white">#{rank}</span>}
        {entry && <StatusBadge status={entry.status} className="absolute bottom-2 left-2" />}
        {media.averageScore && (
          <span className="absolute right-2 top-2 flex items-center gap-1 rounded-lg bg-black/75 px-1.5 py-0.5 text-[11px] font-bold text-white">
            <Star className="h-3 w-3 fill-warn text-warn" />{media.averageScore}%
          </span>
        )}
        {media.type !== "MANGA" && <StatusMenu media={media} compact className="absolute bottom-2 right-2 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100" />}
      </div>
      <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug group-hover:text-accent">{title}</p>
      <p className="mt-0.5 text-xs text-muted">
        {[media.format && FORMAT_LABEL[media.format], media.seasonYear ?? media.startDate?.year, media.episodes ? `${media.episodes} eps` : media.chapters ? `${media.chapters} ch` : null].filter(Boolean).join(" · ")}
      </p>
      {footer}
    </Link>
  );
}

export function CardGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 2xl:grid-cols-6">{children}</div>;
}

export function Rail({ children }: { children: React.ReactNode }) {
  return (
    <div className="scrollbar-none -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
      {children}
    </div>
  );
}

/** +1 progress control used on cards and lists. */
export function ProgressControl({ entry, size = "md" }: { entry: EntryWithMedia; size?: "sm" | "md" }) {
  const { increment } = useTracker();
  const total = entry.media?.episodes ?? null;
  const done = total !== null && entry.progress >= total;
  return (
    <div className="flex items-center gap-2" onClick={(e) => e.preventDefault()}>
      <div className="flex-1">
        <ProgressBar value={entry.progress} max={total} />
        <p className="mt-1 text-xs text-muted">
          Ep <span className="font-semibold text-fg">{entry.progress}</span>/{total ?? "?"}
          {entry.media?.status === "RELEASING" && <span className="ml-1 text-accent">· airing</span>}
        </p>
      </div>
      <button
        disabled={done}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); increment(entry.id, 1); }}
        className={cn("btn-primary shrink-0", size === "sm" ? "h-8 px-2.5 text-xs" : "h-9 px-3")}
        aria-label="Watched one more episode"
      >
        <Plus className="h-4 w-4" />1
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Entry editor
// ---------------------------------------------------------------------------
export function EntryEditor({ entry, open, onClose }: { entry: EntryWithMedia | null; open: boolean; onClose: () => void }) {
  const { update, remove, rematch } = useTracker();
  const [f, setF] = useState<EntryPatch>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [matching, setMatching] = useState(false);

  useEffect(() => {
    if (entry) {
      setF({
        status: entry.status, progress: entry.progress, score: entry.score, notes: entry.notes ?? "", review: entry.review ?? "",
        rewatch_count: entry.rewatch_count, favourite: entry.favourite, started_at: entry.started_at ?? "", completed_at: entry.completed_at ?? "",
      });
      setConfirmDelete(false);
      setMatching(false);
    }
  }, [entry, open]);
  if (!entry) return null;
  const total = entry.media?.episodes ?? null;
  const set = <K extends keyof EntryPatch>(k: K, v: EntryPatch[K]) => setF((x) => ({ ...x, [k]: v }));

  const save = async () => {
    setSaving(true);
    const patch: EntryPatch = {};
    const n = (x: unknown) => (x === "" || x === undefined ? null : x);
    (Object.keys(f) as (keyof EntryPatch)[]).forEach((k) => {
      const v = n(f[k]);
      if (v !== n((entry as unknown as Record<string, unknown>)[k])) (patch as Record<string, unknown>)[k] = v;
    });
    const ok = Object.keys(patch).length ? await update(entry.id, patch) : true;
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={entry.media?.title ?? entry.title} wide>
      <div className="flex gap-4">
        <Cover src={entry.media?.cover} alt={entry.title} className="hidden aspect-[3/4] w-28 shrink-0 rounded-xl sm:block" />
        <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
          {(entry.import_note || entry.match_state !== "matched") && (
            <div className="rounded-xl border border-violet-500/40 bg-violet-500/10 p-3 text-xs sm:col-span-2">
              {entry.match_state === "uncertain" && <p className="font-semibold">The AniList match for “{entry.title}” may be wrong — please check it.</p>}
              {entry.match_state === "not_found" && <p className="font-semibold">“{entry.title}” wasn’t found on AniList automatically.</p>}
              {entry.match_state === "pending" && <p className="font-semibold">Still matching this title to AniList…</p>}
              {entry.import_note && <p className="mt-1 text-muted">{entry.import_note}</p>}
              <button className="mt-2 font-semibold text-accent underline" onClick={() => setMatching(true)}>Change AniList match</button>
            </div>
          )}
          <div>
            <label className="label" htmlFor="st">Status</label>
            <select id="st" className="input" value={f.status} onChange={(e) => set("status", e.target.value as EntryStatus)}>
              {ALL_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="pr">Episodes watched {total ? `(of ${total})` : "(total unknown)"}</label>
            <div className="flex items-center gap-2">
              <button className="btn-outline px-3" onClick={() => set("progress", Math.max(0, (f.progress ?? 0) - 1))} aria-label="Minus one"><Minus className="h-4 w-4" /></button>
              <input id="pr" type="number" min={0} max={total ?? undefined} className="input text-center" value={f.progress ?? 0} onChange={(e) => set("progress", Number(e.target.value))} />
              <button className="btn-outline px-3" onClick={() => set("progress", Math.min(total ?? Infinity, (f.progress ?? 0) + 1))} aria-label="Plus one"><Plus className="h-4 w-4" /></button>
            </div>
            {entry.media?.status === "RELEASING" && <p className="mt-1 text-xs text-muted">Still airing — it won’t auto-complete.</p>}
          </div>
          <div>
            <label className="label" htmlFor="sc">Your score (0–10)</label>
            <div className="flex items-center gap-2">
              <input id="sc" type="range" min={0} max={10} step={0.5} value={f.score ?? 0} onChange={(e) => set("score", Number(e.target.value))} className="flex-1 accent-[rgb(var(--accent))]" />
              <span className="w-12 text-center font-display font-bold">{f.score ?? "—"}</span>
              {f.score !== null && f.score !== undefined && <button className="text-xs text-muted hover:text-accent" onClick={() => set("score", null)}>Clear</button>}
            </div>
          </div>
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <label className="label" htmlFor="rw">Rewatches</label>
              <input id="rw" type="number" min={0} className="input" value={f.rewatch_count ?? 0} onChange={(e) => set("rewatch_count", Math.max(0, Number(e.target.value)))} />
            </div>
            <button onClick={() => set("favourite", !f.favourite)} className={cn("btn-outline h-[38px]", f.favourite && "border-accent text-accent")} aria-pressed={f.favourite}>
              <Heart className={cn("h-4 w-4", f.favourite && "fill-accent")} />Favourite
            </button>
          </div>
          <div>
            <label className="label" htmlFor="sd">Started</label>
            <input id="sd" type="date" className="input" value={f.started_at ?? ""} onChange={(e) => set("started_at", e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="cd">Completed</label>
            <input id="cd" type="date" className="input" value={f.completed_at ?? ""} onChange={(e) => set("completed_at", e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="nt">Notes</label>
            <textarea id="nt" rows={2} className="input" value={f.notes ?? ""} onChange={(e) => set("notes", e.target.value)} placeholder="Quick thoughts…" />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="rv">Review</label>
            <textarea id="rv" rows={4} className="input" value={f.review ?? ""} onChange={(e) => set("review", e.target.value)} placeholder="Your full review…" />
          </div>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        {confirmDelete ? (
          <div className="flex items-center gap-2 text-sm">
            Remove from your list?
            <button className="btn bg-accent px-3 py-1.5 text-accent-fg" onClick={async () => { if (await remove(entry.id)) onClose(); }}>Remove</button>
            <button className="btn-ghost px-3 py-1.5" onClick={() => setConfirmDelete(false)}>Cancel</button>
          </div>
        ) : (
          <button className="btn-ghost text-muted hover:text-accent" onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4" />Remove</button>
        )}
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={save} disabled={saving}>{saving && <Spinner />}Save</button>
        </div>
      </div>
      <MatchPicker
        open={matching}
        initial={entry.search_query ?? entry.title}
        onClose={() => setMatching(false)}
        onPick={async (id) => { await rematch(entry.id, id); setMatching(false); }}
      />
    </Modal>
  );
}

export function MatchPicker({ open, initial, onClose, onPick }: { open: boolean; initial: string; onClose: () => void; onPick: (id: number) => void }) {
  const [q, setQ] = useState(initial);
  const dq = useDebounced(q);
  const [res, setRes] = useState<MediaCard[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setQ(initial), [initial]);
  useEffect(() => {
    if (!open || !dq.trim()) return;
    setRes(null);
    setErr(null);
    api<{ media: MediaCard[] }>(`/api/anilist/browse?q=${encodeURIComponent(dq)}&perPage=12`).then((d) => setRes(d.media)).catch((e) => setErr(e.message));
  }, [dq, open]);
  return (
    <Modal open={open} onClose={onClose} title="Choose the right anime">
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      {err && <p className="text-sm text-accent">{err}</p>}
      {!res && !err && <div className="py-6 text-center"><Spinner className="mx-auto" /></div>}
      {res?.length === 0 && <p className="py-6 text-center text-sm text-muted">No results.</p>}
      <div className="flex flex-col gap-2">
        {res?.map((m) => (
          <button key={m.id} onClick={() => onPick(m.id)} className="flex items-center gap-3 rounded-xl border border-line p-2 text-left hover:border-accent">
            <Cover src={m.coverImage.large} alt={titleOf(m)} className="h-16 w-12 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{titleOf(m)}</p>
              <p className="truncate text-xs text-muted">{m.title.romaji}</p>
              <p className="text-xs text-muted">{[m.format && FORMAT_LABEL[m.format], m.seasonYear, m.episodes && `${m.episodes} eps`].filter(Boolean).join(" · ")}</p>
            </div>
          </button>
        ))}
      </div>
    </Modal>
  );
}
