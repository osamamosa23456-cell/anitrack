"use client";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LayoutGrid, List, Search, SlidersHorizontal, X } from "lucide-react";
import { api, useDebounced, useFetch } from "@/lib/client/api";
import type { MediaCard } from "@/lib/anilist";
import type { PersonCard } from "@/lib/anilist-more";
import { useProfile } from "@/components/providers";
import { AnimeCard, CardGrid, Cover, FORMAT_LABEL, MEDIA_STATUS_LABEL, mediaHref, SEASON_LABEL, StatusMenu, titleOf } from "@/components/anime";
import { CardGridSkeleton, cn, EmptyState, ErrorBox, PageHeader, Section, Spinner } from "@/components/ui";

type Page<T> = { items: T[]; more: boolean };
type MediaPage = { media: MediaCard[]; pageInfo: { hasNextPage: boolean } };
type PeoplePage = { items: PersonCard[]; pageInfo: { hasNextPage: boolean } };
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: THIS_YEAR + 2 - 1940 }, (_, i) => String(THIS_YEAR + 1 - i));
const KINDS: [string, string][] = [["ANIME", "Anime"], ["MANGA", "Manga"], ["characters", "Characters"], ["staff", "Staff"], ["studios", "Studios"]];
const SORTS: [string, string][] = [["POPULARITY_DESC", "Popularity"], ["TRENDING_DESC", "Trending"], ["SCORE_DESC", "Highest rated"], ["FAVOURITES_DESC", "Most favourited"], ["START_DATE_DESC", "Newest"], ["START_DATE", "Oldest"], ["UPDATED_AT_DESC", "Recently updated"], ["TITLE_ROMAJI", "Title"]];
const COUNTRIES: [string, string][] = [["JP", "Japan"], ["KR", "South Korea"], ["CN", "China"], ["TW", "Taiwan"]];
const SOURCES: [string, string][] = [["ORIGINAL", "Original"], ["MANGA", "Manga"], ["LIGHT_NOVEL", "Light novel"], ["WEB_NOVEL", "Web novel"], ["NOVEL", "Novel"], ["VISUAL_NOVEL", "Visual novel"], ["VIDEO_GAME", "Video game"], ["OTHER", "Other"]];
const MANGA_FORMATS = ["MANGA", "NOVEL", "ONE_SHOT"];
// Every filter lives in the URL, so searches can be bookmarked and survive Back.
const KEYS = ["q", "genres", "notGenres", "tags", "year", "season", "format", "status", "country", "source", "minScore", "sort"] as const;
type Filters = Record<(typeof KEYS)[number], string>;
const EMPTY = Object.fromEntries(KEYS.map((k) => [k, ""])) as Filters;
const split = (s: string) => s.split(",").filter(Boolean);

function Shelf({ title, query }: { title: string; query: string }) {
  const { data, error, loading, reload } = useFetch<MediaPage>(`/api/anilist/browse?${query}&perPage=12`);
  return (
    <Section title={title} href={`/discover?${query}`}>
      {loading ? <CardGridSkeleton n={6} /> : error ? <ErrorBox message={error} retry={reload} /> : data?.media.length ? <CardGrid>{data.media.map((m) => <AnimeCard key={m.id} media={m} />)}</CardGrid> : <p className="text-sm text-muted">No data available.</p>}
    </Section>
  );
}

function DetailRow({ m }: { m: MediaCard }) {
  const { profile } = useProfile();
  const title = titleOf(m, profile?.title_language);
  return (
    <div className="card flex gap-4 p-3">
      <Link href={mediaHref(m)}><Cover src={m.coverImage.large} alt={title} className="h-28 w-20 rounded-lg" /></Link>
      <div className="min-w-0 flex-1">
        <Link href={mediaHref(m)} className="font-semibold hover:text-accent">{title}</Link>
        <p className="mt-1 text-sm text-muted">{[m.format && FORMAT_LABEL[m.format], m.seasonYear ?? m.startDate?.year, m.episodes ? `${m.episodes} episodes` : m.chapters ? `${m.chapters} chapters` : null, m.status && MEDIA_STATUS_LABEL[m.status], m.studios?.nodes[0]?.name].filter(Boolean).join(", ")}</p>
        <p className="mt-2 text-sm">{m.genres.join(", ")}</p>
      </div>
      <div className="flex flex-col items-end justify-between">
        <b className="text-accent">{m.averageScore ? `${m.averageScore}%` : "No score"}</b>
        {m.type !== "MANGA" && <StatusMenu media={m} compact />}
      </div>
    </div>
  );
}

function Pick({ label, value, any, options, onChange }: { label: string; value: string; any: string; options: [string, string][]; onChange: (v: string) => void }) {
  return <label className="block"><span className="label">{label}</span><select className="input" value={value} onChange={(e) => onChange(e.target.value)}><option value="">{any}</option>{options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>;
}

function Discover() {
  const params = useSearchParams();
  const router = useRouter();
  const read = () => Object.fromEntries(KEYS.map((k) => [k, params.get(k) ?? ""])) as Filters;
  const [kind, setKind] = useState(params.get("type") ?? "ANIME");
  const [f, setF] = useState<Filters>(read);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(false);
  const [allGenres, setAllGenres] = useState(false);
  const isMedia = kind === "ANIME" || kind === "MANGA";
  const q = useDebounced(f.q);
  const genreList = useFetch<{ genres: string[] }>("/api/anilist/genres");
  const tagList = useFetch<{ tags: { name: string; category: string }[] }>("/api/anilist/tags");

  const query = useMemo(() => {
    const u = new URLSearchParams();
    if (kind !== "ANIME") u.set("type", kind);
    KEYS.forEach((k) => { const v = k === "q" ? q.trim() : f[k]; if (v && (isMedia || k === "q")) u.set(k, v); });
    return u.toString();
  }, [f, q, kind, isMedia]);

  // The URL and the form follow each other: links elsewhere in the app land here with filters set.
  const [sent, setSent] = useState(query);
  const url = params.toString();
  useEffect(() => { if (query !== sent) { setSent(query); router.replace(query ? `/discover?${query}` : "/discover", { scroll: false }); } }, [query, sent, router]);
  useEffect(() => {
    if (new URLSearchParams(sent).toString() === url) return;
    setKind(params.get("type") ?? "ANIME"); setF(read());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const active = query !== "";
  const [res, setRes] = useState<Page<MediaCard | PersonCard>>({ items: [], more: false });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const load = async (p: number): Promise<Page<MediaCard | PersonCard>> => {
    if (isMedia) { const d = await api<MediaPage>(`/api/anilist/browse?${query}&page=${p}&perPage=30`); return { items: d.media, more: d.pageInfo.hasNextPage }; }
    const d = await api<PeoplePage>(`/api/anilist/people?kind=${kind}&q=${encodeURIComponent(q.trim())}&page=${p}`);
    return { items: d.items, more: d.pageInfo.hasNextPage };
  };
  useEffect(() => {
    if (!active) return;
    let off = false;
    setLoading(true); setError(null); setPage(1); setRes({ items: [], more: false });
    load(1).then((d) => !off && setRes(d)).catch((e) => !off && setError(e.message)).finally(() => !off && setLoading(false));
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, attempt]);
  const loadMore = async () => {
    const forQuery = query;
    setLoading(true); setError(null);
    try {
      const d = await load(page + 1);
      if (forQuery !== query) return;
      setRes((r) => ({ items: [...r.items, ...d.items.filter((m) => !r.items.some((x) => x.id === m.id))], more: d.more }));
      setPage((p) => p + 1);
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  };

  const set = (k: keyof Filters, v: string) => setF((x) => ({ ...x, [k]: v }));
  const genres = split(f.genres), not = split(f.notGenres), tags = split(f.tags);
  const cycleGenre = (g: string) => setF((x) => {
    const yes = split(x.genres), no = split(x.notGenres);
    if (yes.includes(g)) return { ...x, genres: yes.filter((y) => y !== g).join(","), notGenres: [...no, g].join(",") };
    if (no.includes(g)) return { ...x, notGenres: no.filter((y) => y !== g).join(",") };
    return { ...x, genres: [...yes, g].join(",") };
  });
  const count = KEYS.filter((k) => k !== "q" && f[k]).length;
  const switchKind = (k: string) => { setKind(k); setRes({ items: [], more: false }); setF((x) => ({ ...x, season: "", format: "" })); };
  const formats = Object.entries(FORMAT_LABEL).filter(([k]) => MANGA_FORMATS.includes(k) === (kind === "MANGA"));
  const shownGenres = (genreList.data?.genres ?? []).filter((g, i) => allGenres || i < 10 || genres.includes(g) || not.includes(g));

  return (
    <div>
      <PageHeader title="Discover" subtitle="Live from AniList: anime, manga, characters, staff and studios." />
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="What to search">
        {KINDS.map(([k, l]) => <button key={k} className={cn("chip px-4 py-2 text-sm", kind === k && "chip-on")} aria-pressed={kind === k} onClick={() => switchKind(k)}>{l}</button>)}
      </div>
      <div className="mb-6 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <input className="input py-3 pl-10 text-base" aria-label="Search by name" placeholder={isMedia ? "English, Japanese or alternative title" : "Search by name"} value={f.q} onChange={(e) => set("q", e.target.value)} autoFocus />
        </div>
        {isMedia && <button className="btn-outline lg:hidden" aria-expanded={open} onClick={() => setOpen((o) => !o)}><SlidersHorizontal className="h-4 w-4" />Filters{count > 0 && ` (${count})`}</button>}
      </div>

      <div className={cn(isMedia && "lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-8")}>
        {isMedia && (
          <aside className={cn("card mb-6 h-fit space-y-4 p-4 lg:sticky lg:top-20 lg:block lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto", !open && "hidden")}>
            <div className="flex items-center justify-between"><h2 className="font-bold">Filters</h2>{(count > 0 || f.q) && <button className="btn-ghost px-2 py-1" onClick={() => setF(EMPTY)}><X className="h-4 w-4" />Clear</button>}</div>
            <Pick label="Sort by" value={f.sort} any={q ? "Best match" : "Popularity"} options={SORTS} onChange={(v) => set("sort", v)} />
            <div>
              <p className="label">Genres</p>
              <p className="mb-2 text-xs text-muted">Tap once to include, twice to exclude.</p>
              <div className="flex flex-wrap gap-1.5">
                {genreList.loading && <Spinner />}
                {genreList.error && <span className="text-xs">Genres unavailable: {genreList.error}</span>}
                {shownGenres.map((g) => <button key={g} onClick={() => cycleGenre(g)} aria-label={`${g}${genres.includes(g) ? ", included" : not.includes(g) ? ", excluded" : ""}`} className={cn("chip", genres.includes(g) && "chip-on", not.includes(g) && "text-muted line-through")}>{g}</button>)}
                {(genreList.data?.genres.length ?? 0) > 10 && <button className="px-2 text-xs font-semibold text-accent" onClick={() => setAllGenres((a) => !a)}>{allGenres ? "Fewer" : "All genres"}</button>}
              </div>
            </div>
            <div>
              <label><span className="label">Tags</span>
                <select className="input" value="" onChange={(e) => e.target.value && set("tags", [...tags, e.target.value].join(","))}>
                  <option value="">Add a tag</option>
                  {Object.entries(Object.groupBy(tagList.data?.tags ?? [], (t) => t.category)).map(([c, ts]) => <optgroup key={c} label={c}>{ts!.filter((t) => !tags.includes(t.name)).map((t) => <option key={t.name}>{t.name}</option>)}</optgroup>)}
                </select></label>
              {tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{tags.map((t) => <button key={t} className="chip chip-on" aria-label={`Remove tag ${t}`} onClick={() => set("tags", tags.filter((x) => x !== t).join(","))}>{t}<X className="h-3 w-3" /></button>)}</div>}
            </div>
            <Pick label="Year" value={f.year} any="Any year" options={YEARS.map((y) => [y, y])} onChange={(v) => set("year", v)} />
            {kind === "ANIME" && <Pick label="Season" value={f.season} any="Any season" options={Object.entries(SEASON_LABEL)} onChange={(v) => set("season", v)} />}
            <Pick label="Format" value={f.format} any="Any format" options={formats} onChange={(v) => set("format", v)} />
            <Pick label="Status" value={f.status} any="Any status" options={Object.entries(MEDIA_STATUS_LABEL).map(([k, l]) => [k, kind === "MANGA" && k === "RELEASING" ? "Publishing" : l])} onChange={(v) => set("status", v)} />
            <Pick label="Average score" value={f.minScore} any="Any score" options={["60", "70", "75", "80", "85"].map((n) => [n, `${n}% or higher`])} onChange={(v) => set("minScore", v)} />
            <Pick label="Country" value={f.country} any="Any country" options={COUNTRIES} onChange={(v) => set("country", v)} />
            <Pick label="Adapted from" value={f.source} any="Any source" options={SOURCES} onChange={(v) => set("source", v)} />
          </aside>
        )}

        <div className="min-w-0">
          {active ? (
            <>
              {isMedia && <div className="mb-4 flex justify-end gap-1">
                <button className={cn("btn-ghost p-2", !list && "text-accent")} aria-label="Show as covers" aria-pressed={!list} onClick={() => setList(false)}><LayoutGrid className="h-5 w-5" /></button>
                <button className={cn("btn-ghost p-2", list && "text-accent")} aria-label="Show as detailed list" aria-pressed={list} onClick={() => setList(true)}><List className="h-5 w-5" /></button>
              </div>}
              {error && <div className="mb-4"><ErrorBox message={error} retry={() => setAttempt((a) => a + 1)} /></div>}
              {loading && !res.items.length ? <CardGridSkeleton /> : !res.items.length ? !error && <EmptyState icon={<Search className="h-8 w-8" />} title="No matches" body="Try a different spelling, the Japanese name, or fewer filters." />
                : isMedia ? (list ? <div className="space-y-3">{(res.items as MediaCard[]).map((m) => <DetailRow key={m.id} m={m} />)}</div> : <CardGrid>{(res.items as MediaCard[]).map((m) => <AnimeCard key={m.id} media={m} />)}</CardGrid>)
                : <CardGrid>{(res.items as PersonCard[]).map((p) => {
                    if (typeof p.name === "string") return <Link key={p.id} href={`/studio/${p.id}`} className="card p-4 transition hover:border-accent/60"><b>{p.name}</b><span className="mt-1 block text-xs text-muted">{(p.favourites ?? 0).toLocaleString()} favourites</span></Link>;
                    return <Link key={p.id} href={`/${kind === "staff" ? "staff" : "character"}/${p.id}`} className="group"><Cover src={p.image?.large} alt={p.name.full ?? ""} className="aspect-[3/4] rounded-xl" /><p className="mt-2 text-sm font-semibold group-hover:text-accent">{p.name.full}</p><p className="text-xs text-muted">{p.name.native}</p></Link>;
                  })}</CardGrid>}
              {res.more && <div className="mt-8 text-center"><button className="btn-outline" onClick={loadMore} disabled={loading}>{loading && <Spinner />}Load more</button></div>}
            </>
          ) : (
            <>
              <Shelf title="Trending now" query="sort=TRENDING_DESC" />
              <Shelf title="Airing now" query="status=RELEASING&sort=POPULARITY_DESC" />
              <Shelf title="Upcoming" query="status=NOT_YET_RELEASED&sort=POPULARITY_DESC" />
              <Shelf title="Highest rated" query="sort=SCORE_DESC" />
              <Shelf title="Trending manga" query="type=MANGA&sort=TRENDING_DESC" />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense><Discover /></Suspense>;
}
