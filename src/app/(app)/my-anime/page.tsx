"use client";
import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowDownUp, Heart, LayoutGrid, List, LibraryBig, Pencil, Search, Star } from "lucide-react";
import { STATUS_LABEL, type EntryStatus, type EntryWithMedia } from "@/lib/types";
import { useTracker } from "@/components/providers";
import { Cover, EntryEditor, ProgressControl } from "@/components/anime";
import { cn, EmptyState, ErrorBox, PageHeader, StatusBadge, STATUS_DOT } from "@/components/ui";

const TABS: { key: string; label: string; match: (s: EntryStatus) => boolean }[] = [
  { key: "ALL", label: "All", match: (s) => !["NOT_WATCHED", "NOT_INTERESTED"].includes(s) },
  { key: "WATCHING", label: "Watching", match: (s) => s === "WATCHING" },
  { key: "COMPLETED", label: "Completed", match: (s) => s === "COMPLETED" },
  { key: "PLANNING", label: "Planning", match: (s) => s === "PLANNING" },
  { key: "PAUSED", label: "On Hold", match: (s) => s === "PAUSED" },
  { key: "DROPPED", label: "Dropped", match: (s) => s === "DROPPED" },
  { key: "REVIEW", label: "Needs Confirmation", match: (s) => s === "NEEDS_CONFIRMATION" || s === "NEEDS_REVIEW" },
  { key: "EXCLUDED", label: "Not Watching", match: (s) => s === "NOT_WATCHED" || s === "NOT_INTERESTED" },
];

const SORTS = {
  updated: { label: "Last updated", fn: (a: EntryWithMedia, b: EntryWithMedia) => b.updated_at.localeCompare(a.updated_at) },
  title: { label: "Title", fn: (a: EntryWithMedia, b: EntryWithMedia) => (a.media?.title ?? a.title).localeCompare(b.media?.title ?? b.title) },
  score: { label: "Your score", fn: (a: EntryWithMedia, b: EntryWithMedia) => (b.score ?? -1) - (a.score ?? -1) },
  progress: { label: "Progress", fn: (a: EntryWithMedia, b: EntryWithMedia) => pct(b) - pct(a) || b.progress - a.progress },
  year: { label: "Release year", fn: (a: EntryWithMedia, b: EntryWithMedia) => (b.media?.season_year ?? 0) - (a.media?.season_year ?? 0) },
  started: { label: "Start date", fn: (a: EntryWithMedia, b: EntryWithMedia) => (b.started_at ?? "").localeCompare(a.started_at ?? "") },
  completed: { label: "Completion date", fn: (a: EntryWithMedia, b: EntryWithMedia) => (b.completed_at ?? "").localeCompare(a.completed_at ?? "") },
  added: { label: "Date added", fn: (a: EntryWithMedia, b: EntryWithMedia) => b.created_at.localeCompare(a.created_at) },
};
type SortKey = keyof typeof SORTS;
const pct = (e: EntryWithMedia) => (e.media?.episodes ? e.progress / e.media.episodes : 0);

function MyAnime() {
  const params = useSearchParams();
  const router = useRouter();
  const { entries, loading, error, reload } = useTracker();
  const tab = params.get("status") ?? "ALL";
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("updated");
  const [asc, setAsc] = useState(false);
  const [genre, setGenre] = useState("");
  const [year, setYear] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [view, setView] = useState<"list" | "grid">("list");
  const [editingId, setEditingId] = useState<string | null>(null);

  const genres = useMemo(() => [...new Set(entries.flatMap((e) => e.media?.genres ?? []))].sort(), [entries]);
  const years = useMemo(() => [...new Set(entries.map((e) => e.media?.season_year).filter(Boolean) as number[])].sort((a, b) => b - a), [entries]);
  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.key, entries.filter((e) => t.match(e.status)).length])), [entries]);

  const shown = useMemo(() => {
    const t = TABS.find((x) => x.key === tab) ?? TABS[0];
    const needle = q.trim().toLowerCase();
    const list = entries.filter((e) =>
      t.match(e.status) &&
      (!needle || [e.title, e.media?.title].some((x) => x?.toLowerCase().includes(needle))) &&
      (!genre || e.media?.genres.includes(genre)) &&
      (!year || String(e.media?.season_year) === year) &&
      (!favOnly || e.favourite),
    );
    list.sort(SORTS[sort].fn);
    return asc ? list.reverse() : list;
  }, [entries, tab, q, genre, year, favOnly, sort, asc]);

  const editing = entries.find((e) => e.id === editingId) ?? null;
  const setTab = (k: string) => router.replace(k === "ALL" ? "/my-anime" : `/my-anime?status=${k}`, { scroll: false });

  return (
    <div>
      <PageHeader title="My Anime" subtitle={`${counts.ALL ?? 0} titles on your list`} actions={<Link href="/discover" className="btn-primary">Add anime</Link>} />

      <div className="scrollbar-none -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={cn("chip shrink-0 py-1.5", tab === t.key && "chip-on")}>
            {t.label}<span className="text-muted">{counts[t.key]}</span>
          </button>
        ))}
      </div>

      <div className="card mb-5 grid grid-cols-2 gap-2 p-3 sm:grid-cols-[1fr_auto_auto_auto_auto_auto]">
        <div className="relative col-span-2 sm:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" placeholder="Filter by title" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input sm:w-36" value={genre} onChange={(e) => setGenre(e.target.value)} aria-label="Genre">
          <option value="">All genres</option>{genres.map((g) => <option key={g}>{g}</option>)}
        </select>
        <select className="input sm:w-28" value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year">
          <option value="">All years</option>{years.map((y) => <option key={y}>{y}</option>)}
        </select>
        <div className="col-span-2 flex gap-2 sm:col-span-1">
          <select className="input sm:w-40" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort">
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <button className="btn-outline px-2.5" onClick={() => setAsc((a) => !a)} aria-label="Reverse order" title="Reverse order"><ArrowDownUp className="h-4 w-4" /></button>
        </div>
        <button className={cn("btn-outline", favOnly && "border-accent text-accent")} onClick={() => setFavOnly((f) => !f)} aria-pressed={favOnly}><Heart className={cn("h-4 w-4", favOnly && "fill-accent")} /><span className="sm:hidden">Favourites</span></button>
        <div className="flex rounded-xl border border-line p-0.5">
          <button className={cn("flex-1 rounded-lg p-1.5", view === "list" && "bg-raised")} onClick={() => setView("list")} aria-label="List view"><List className="mx-auto h-4 w-4" /></button>
          <button className={cn("flex-1 rounded-lg p-1.5", view === "grid" && "bg-raised")} onClick={() => setView("grid")} aria-label="Grid view"><LayoutGrid className="mx-auto h-4 w-4" /></button>
        </div>
      </div>

      {error && <ErrorBox message={error} retry={reload} />}
      {loading ? (
        <div className="flex flex-col gap-2">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-20" />)}</div>
      ) : shown.length === 0 ? (
        <EmptyState icon={<LibraryBig className="h-8 w-8" />} title="Nothing here" body={q || genre || year || favOnly ? "No titles match these filters." : "Add anime from Discover or ask the AI to do it for you."} />
      ) : view === "list" ? (
        <div className="card divide-y divide-line overflow-hidden">
          {shown.map((e) => (
            <div key={e.id} className="flex items-center gap-3 p-3 transition hover:bg-raised/50">
              <Link href={e.anilist_id ? `/anime/${e.anilist_id}` : "#"} className="shrink-0">
                <Cover src={e.media?.cover} alt={e.title} className="h-[72px] w-[52px] rounded-lg" />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_DOT[e.status])} title={STATUS_LABEL[e.status]} />
                  <button onClick={() => setEditingId(e.id)} className="truncate text-left text-sm font-semibold hover:text-accent">{e.media?.title ?? e.title}</button>
                  {e.favourite && <Heart className="h-3.5 w-3.5 shrink-0 fill-accent text-accent" />}
                </div>
                <p className="mt-0.5 truncate text-xs text-muted">
                  {[STATUS_LABEL[e.status], e.media?.season_year, e.media?.genres.slice(0, 3).join(", ")].filter(Boolean).join(" · ")}
                  {e.match_state !== "matched" && <span className="ml-1 text-violet-400">· check match</span>}
                </p>
                <div className="mt-2 max-w-sm md:hidden">
                  {e.status === "WATCHING" || e.status === "NEEDS_CONFIRMATION" ? <ProgressControl entry={e} size="sm" /> : null}
                </div>
              </div>
              <div className="hidden w-56 md:block">
                {["WATCHING", "NEEDS_CONFIRMATION", "PAUSED"].includes(e.status) ? <ProgressControl entry={e} size="sm" /> : (
                  <p className="text-xs text-muted">{e.progress}/{e.media?.episodes ?? "?"} eps</p>
                )}
              </div>
              <div className="w-14 text-right">
                {e.score !== null ? <span className="inline-flex items-center gap-1 text-sm font-bold"><Star className="h-3.5 w-3.5 fill-warn text-warn" />{e.score}</span> : <span className="text-xs text-muted">—</span>}
              </div>
              <button className="btn-ghost p-2" onClick={() => setEditingId(e.id)} aria-label="Edit"><Pencil className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {shown.map((e) => (
            <div key={e.id} className="group animate-fade-up">
              <button onClick={() => setEditingId(e.id)} className="relative block w-full">
                <Cover src={e.media?.cover} alt={e.title} className="aspect-[3/4] rounded-xl ring-1 ring-line transition group-hover:-translate-y-1" />
                <StatusBadge status={e.status} className="absolute bottom-2 left-2" />
                {e.score !== null && <span className="absolute right-2 top-2 rounded-lg bg-black/75 px-1.5 py-0.5 text-xs font-bold text-white">★ {e.score}</span>}
              </button>
              <p className="mt-2 line-clamp-2 text-sm font-semibold">{e.media?.title ?? e.title}</p>
              {(e.status === "WATCHING" || e.status === "NEEDS_CONFIRMATION") && <div className="mt-1"><ProgressControl entry={e} size="sm" /></div>}
            </div>
          ))}
        </div>
      )}
      <EntryEditor entry={editing} open={!!editing} onClose={() => setEditingId(null)} />
    </div>
  );
}

export default function Page() {
  return <Suspense><MyAnime /></Suspense>;
}
