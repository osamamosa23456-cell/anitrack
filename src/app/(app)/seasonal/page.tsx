"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { useFetch } from "@/lib/client/api";
import type { MediaCard } from "@/lib/anilist";
import { AnimeCard, CardGrid, SEASON_LABEL } from "@/components/anime";
import { CardGridSkeleton, cn, EmptyState, ErrorBox, PageHeader } from "@/components/ui";

const ORDER = ["WINTER", "SPRING", "SUMMER", "FALL"];
function current() {
  const d = new Date();
  return { season: ORDER[Math.floor(d.getMonth() / 3)], year: d.getFullYear() };
}
function shift(s: { season: string; year: number }, by: number) {
  let i = ORDER.indexOf(s.season) + by;
  let y = s.year;
  while (i < 0) { i += 4; y--; }
  while (i > 3) { i -= 4; y++; }
  return { season: ORDER[i], year: y };
}
function countdown(sec: number) {
  const diff = sec * 1000 - Date.now();
  if (diff <= 0) return "airing now";
  const d = Math.floor(diff / 86400000), h = Math.floor((diff % 86400000) / 3600000), m = Math.floor((diff % 3600000) / 60000);
  return d > 0 ? `${d}d ${h}h` : `${h}h ${m}m`;
}

export default function SeasonalPage() {
  const [s, setS] = useState(current);
  const [format, setFormat] = useState("TV");
  const [sort, setSort] = useState("POPULARITY_DESC");
  const q = `/api/anilist/browse?season=${s.season}&year=${s.year}&perPage=50&sort=${sort}${format ? `&format=${format}` : ""}`;
  const { data, error, loading, reload } = useFetch<{ media: MediaCard[] }>(q);
  const now = current();
  const label = s.season === now.season && s.year === now.year ? "This season" : JSON.stringify(s) === JSON.stringify(shift(now, 1)) ? "Next season" : JSON.stringify(s) === JSON.stringify(shift(now, -1)) ? "Last season" : null;

  return (
    <div>
      <PageHeader title="Seasonal Anime" subtitle="Browse each anime season and follow what's airing next." />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="card flex items-center gap-1 p-1">
          <button className="btn-ghost p-2" onClick={() => setS((x) => shift(x, -1))} aria-label="Previous season"><ChevronLeft className="h-5 w-5" /></button>
          <div className="min-w-[150px] text-center">
            <p className="font-display text-lg font-bold">{SEASON_LABEL[s.season]} {s.year}</p>
            {label && <p className="-mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-accent">{label}</p>}
          </div>
          <button className="btn-ghost p-2" onClick={() => setS((x) => shift(x, 1))} aria-label="Next season"><ChevronRight className="h-5 w-5" /></button>
        </div>
        <div className="flex gap-2">
          {[["TV", "TV"], ["ONA", "ONA"], ["MOVIE", "Movies"], ["", "All"]].map(([k, v]) => (
            <button key={k} className={cn("chip py-1.5", format === k && "chip-on")} onClick={() => setFormat(k)}>{v}</button>
          ))}
        </div>
        <select className="input w-auto" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="POPULARITY_DESC">Popularity</option>
          <option value="SCORE_DESC">Score</option>
          <option value="TRENDING_DESC">Trending</option>
          <option value="START_DATE_DESC">Start date</option>
          <option value="TITLE_ROMAJI">Title</option>
        </select>
        {(s.season !== now.season || s.year !== now.year) && <button className="btn-ghost" onClick={() => setS(now)}>Back to this season</button>}
      </div>

      {loading ? <CardGridSkeleton n={18} /> : error ? <ErrorBox message={error} retry={reload} /> : !data?.media.length ? (
        <EmptyState title="Nothing announced yet" body="AniList has no titles for this season and format yet." />
      ) : (
        <CardGrid>
          {data.media.map((m) => (
            <AnimeCard
              key={m.id}
              media={m}
              footer={m.nextAiringEpisode ? (
                <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-accent"><Clock className="h-3 w-3" />Ep {m.nextAiringEpisode.episode} in {countdown(m.nextAiringEpisode.airingAt)}</p>
              ) : m.status === "NOT_YET_RELEASED" ? <p className="mt-1 text-xs text-muted">Not yet aired</p> : null}
            />
          ))}
        </CardGrid>
      )}
    </div>
  );
}
