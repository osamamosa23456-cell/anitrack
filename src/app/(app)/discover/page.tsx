"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { api, useDebounced, useFetch } from "@/lib/client/api";
import type { MediaCard } from "@/lib/anilist";
import { AnimeCard, CardGrid, FORMAT_LABEL, SEASON_LABEL } from "@/components/anime";
import { CardGridSkeleton, cn, EmptyState, ErrorBox, PageHeader, Section, Spinner } from "@/components/ui";

type Page = { media: MediaCard[]; pageInfo: { hasNextPage: boolean } };
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: THIS_YEAR + 2 - 1970 }, (_, i) => THIS_YEAR + 1 - i);
const SORT_LABEL: Record<string, string> = {
  POPULARITY_DESC: "Popularity", TRENDING_DESC: "Trending", SCORE_DESC: "Highest rated", START_DATE_DESC: "Newest", FAVOURITES_DESC: "Most favourited", TITLE_ROMAJI: "Title",
};
const STATUS_OPTS: Record<string, string> = { RELEASING: "Airing", FINISHED: "Finished", NOT_YET_RELEASED: "Upcoming" };

function Shelf({ title, query }: { title: string; query: string }) {
  const { data, error, loading, reload } = useFetch<Page>(`/api/anilist/browse?${query}&perPage=12`);
  return (
    <Section title={title}>
      {loading ? <CardGridSkeleton n={6} /> : error ? <ErrorBox message={error} retry={reload} /> : data?.media.length ? (
        <CardGrid>{data.media.map((m, i) => <AnimeCard key={m.id} media={m} rank={query.includes("SCORE_DESC") ? i + 1 : undefined} />)}</CardGrid>
      ) : <p className="text-sm text-muted">No data available.</p>}
    </Section>
  );
}

function Discover() {
  const params = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [genres, setGenres] = useState<string[]>(params.get("genres")?.split(",").filter(Boolean) ?? []);
  const [year, setYear] = useState(params.get("year") ?? "");
  const [season, setSeason] = useState(params.get("season") ?? "");
  const [format, setFormat] = useState(params.get("format") ?? "");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [sort, setSort] = useState(params.get("sort") ?? "");
  const [showFilters, setShowFilters] = useState(false);
  const dq = useDebounced(q);
  const genreList = useFetch<{ genres: string[] }>("/api/anilist/genres");

  // Sync when the global search bar navigates here with a new query.
  const urlQ = params.get("q") ?? "";
  useEffect(() => {
    if (urlQ !== dq.trim()) setQ(urlQ);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQ]);

  const active = Boolean(dq.trim() || genres.length || year || season || format || status || sort);
  const query = useMemo(() => {
    const u = new URLSearchParams();
    if (dq.trim()) u.set("q", dq.trim());
    if (genres.length) u.set("genres", genres.join(","));
    if (year) u.set("year", year);
    if (season) u.set("season", season);
    if (format) u.set("format", format);
    if (status) u.set("status", status);
    if (sort) u.set("sort", sort);
    return u.toString();
  }, [dq, genres, year, season, format, status, sort]);

  useEffect(() => { router.replace(query ? `/discover?${query}` : "/discover", { scroll: false }); }, [query, router]);

  const [results, setResults] = useState<MediaCard[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setLoading(true); setError(null); setPage(1);
    api<Page>(`/api/anilist/browse?${query}&page=1&perPage=30`)
      .then((d) => { if (!cancelled) { setResults(d.media); setHasMore(d.pageInfo.hasNextPage); } })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [query, active]);

  const loadMore = async () => {
    setLoading(true);
    try {
      const d = await api<Page>(`/api/anilist/browse?${query}&page=${page + 1}&perPage=30`);
      setResults((r) => [...r, ...d.media.filter((m) => !r.some((x) => x.id === m.id))]);
      setHasMore(d.pageInfo.hasNextPage);
      setPage((p) => p + 1);
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  };

  const clear = () => { setQ(""); setGenres([]); setYear(""); setSeason(""); setFormat(""); setStatus(""); setSort(""); };
  const filterCount = genres.length + [year, season, format, status, sort].filter(Boolean).length;

  return (
    <div>
      <PageHeader title="Discover" subtitle="Search titles and alternative names, or browse by genre, year and season. Data from AniList." />
      <div className="mb-4 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className="input py-2.5 pl-9" placeholder="Search by English, Japanese or alternative title…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        </div>
        <button className={cn("btn-outline", filterCount > 0 && "border-accent text-accent")} onClick={() => setShowFilters((s) => !s)}>
          <SlidersHorizontal className="h-4 w-4" /><span className="hidden sm:inline">Filters</span>{filterCount > 0 && <span>({filterCount})</span>}
        </button>
        {active && <button className="btn-ghost" onClick={clear}><X className="h-4 w-4" /><span className="hidden sm:inline">Clear</span></button>}
      </div>

      {showFilters && (
        <div className="card mb-6 animate-fade-up p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <select className="input" value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year"><option value="">Any year</option>{YEARS.map((y) => <option key={y}>{y}</option>)}</select>
            <select className="input" value={season} onChange={(e) => setSeason(e.target.value)} aria-label="Season"><option value="">Any season</option>{Object.entries(SEASON_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <select className="input" value={format} onChange={(e) => setFormat(e.target.value)} aria-label="Format"><option value="">Any format</option>{Object.entries(FORMAT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Airing status"><option value="">Any status</option>{Object.entries(STATUS_OPTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <select className="input col-span-2 sm:col-span-1" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="">{dq ? "Best match" : "Popularity"}</option>{Object.entries(SORT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </div>
          <p className="label mt-4">Genres</p>
          <div className="flex flex-wrap gap-2">
            {genreList.loading && <Spinner />}
            {genreList.error && <span className="text-xs text-accent">Genres unavailable: {genreList.error}</span>}
            {genreList.data?.genres.map((g) => (
              <button key={g} onClick={() => setGenres((x) => (x.includes(g) ? x.filter((y) => y !== g) : [...x, g]))} className={cn("chip", genres.includes(g) && "chip-on")}>{g}</button>
            ))}
          </div>
        </div>
      )}

      {active ? (
        <>
          {error && <ErrorBox message={error} />}
          {loading && !results.length ? <CardGridSkeleton /> : results.length === 0 && !error ? (
            <EmptyState icon={<Search className="h-8 w-8" />} title="No anime found" body="Try a different spelling, the Japanese title, or fewer filters." />
          ) : (
            <CardGrid>{results.map((m) => <AnimeCard key={m.id} media={m} />)}</CardGrid>
          )}
          {hasMore && <div className="mt-8 text-center"><button className="btn-outline" onClick={loadMore} disabled={loading}>{loading && <Spinner />}Load more</button></div>}
        </>
      ) : (
        <>
          <Shelf title="Trending now" query="sort=TRENDING_DESC" />
          <Shelf title="Airing now" query="status=RELEASING&sort=POPULARITY_DESC" />
          <Shelf title="Upcoming" query="status=NOT_YET_RELEASED&sort=POPULARITY_DESC" />
          <Shelf title="Recently released" query={`status=FINISHED&year=${THIS_YEAR}&sort=START_DATE_DESC`} />
          <Shelf title="All-time popular" query="sort=POPULARITY_DESC" />
          <Shelf title="Highest rated" query="sort=SCORE_DESC" />
        </>
      )}
    </div>
  );
}

export default function Page() {
  return <Suspense><Discover /></Suspense>;
}
