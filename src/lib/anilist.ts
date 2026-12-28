// AniList GraphQL client (https://docs.anilist.co). Used only for public anime
// metadata and artwork; personal tracker data lives in Supabase.
// AniList asks clients to respect its rate limit (currently ~30-90 req/min), so
// responses are cached in memory and 429s are retried after Retry-After.
import "server-only";
import type { MediaCore, MediaStatus } from "./types";

const ENDPOINT = process.env.ANILIST_ENDPOINT || "https://graphql.anilist.co";
const cache = new Map<string, { at: number; data: unknown }>();
const TTL_MS = 30 * 60 * 1000;
/** Pages people look at directly stay within five minutes of AniList. */
export const LIVE_TTL = 5 * 60 * 1000;

export class AniListError extends Error {}

export async function anilist<T>(query: string, variables: Record<string, unknown> = {}, ttl = TTL_MS): Promise<T> {
  const key = JSON.stringify([query, variables]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data as T;

  for (let attempt = 0; attempt < 3; attempt++) {
    let res: Response;
    try {
      res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query, variables }),
        cache: "no-store",
      });
    } catch (e) {
      throw new AniListError(`Could not reach AniList: ${(e as Error).message}`);
    }
    if (res.status === 429) {
      const wait = Math.min(Number(res.headers.get("Retry-After") ?? "2"), 10);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    const json = (await res.json().catch(() => null)) as { data?: T; errors?: { message: string }[] } | null;
    if (!res.ok || !json || json.errors?.length) {
      throw new AniListError(json?.errors?.[0]?.message ?? `AniList request failed (${res.status})`);
    }
    if (cache.size > 500) cache.delete(cache.keys().next().value as string);
    cache.set(key, { at: Date.now(), data: json.data });
    return json.data as T;
  }
  throw new AniListError("AniList rate limit reached. Please try again in a minute.");
}

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------
export interface Title { romaji: string | null; english: string | null; native: string | null; userPreferred?: string | null }
export interface MediaCard {
  id: number;
  type?: "ANIME" | "MANGA";
  chapters?: number | null;
  volumes?: number | null;
  title: Title;
  synonyms?: string[];
  coverImage: { extraLarge: string | null; large: string | null; color: string | null };
  bannerImage?: string | null;
  format: string | null;
  status: MediaStatus | null;
  episodes: number | null;
  duration: number | null;
  season: string | null;
  seasonYear: number | null;
  averageScore: number | null;
  popularity: number | null;
  genres: string[];
  startDate?: { year: number | null; month: number | null; day: number | null };
  nextAiringEpisode?: { episode: number; airingAt: number } | null;
  studios?: { nodes: { name: string }[] };
}
export interface Tag { name: string; rank: number; isMediaSpoiler: boolean; isGeneralSpoiler: boolean; category: string }
export interface MediaDetail extends MediaCard {
  description: string | null;
  tags: Tag[];
  meanScore: number | null;
  source: string | null;
  endDate: { year: number | null; month: number | null; day: number | null };
  trailer: { id: string; site: string } | null;
  siteUrl: string;
  studios: { nodes: { name: string; isAnimationStudio?: boolean }[] };
  relations: { edges: { relationType: string; node: MediaCard }[] };
  recommendations: { nodes: { rating: number; mediaRecommendation: MediaCard | null }[] };
}

export const CARD = `
  id type chapters volumes title { romaji english native userPreferred } synonyms
  coverImage { extraLarge large color } bannerImage
  format status episodes duration season seasonYear averageScore popularity genres
  startDate { year month day }
  nextAiringEpisode { episode airingAt }
  studios(isMain: true) { nodes { name } }
`;

export const displayTitle = (t: Title, lang: "english" | "romaji" = "english") =>
  (lang === "english" ? t.english || t.romaji : t.romaji || t.english) || t.native || "Untitled";

export function toCore(m: MediaCard): MediaCore {
  return {
    anilist_id: m.id,
    title: displayTitle(m.title),
    episodes: m.episodes,
    duration: m.duration,
    status: m.status,
    format: m.format,
    season: m.season,
    season_year: m.seasonYear ?? m.startDate?.year ?? null,
    genres: m.genres ?? [],
    cover: m.coverImage?.extraLarge ?? m.coverImage?.large ?? null,
  };
}

/** AniList descriptions are HTML. Convert to plain text with paragraph breaks. */
export function cleanDescription(html: string | null): string {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(i|b|em|strong)>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&").replace(/&mdash;/g, "—")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------
export interface BrowseParams {
  type?: "ANIME" | "MANGA";
  search?: string;
  notGenres?: string[];
  tags?: string[];
  country?: string;
  source?: string;
  minScore?: number;
  genres?: string[];
  year?: number;
  season?: string;
  format?: string;
  status?: string;
  sort?: string[];
  page?: number;
  perPage?: number;
  excludeIds?: number[];
  ids?: number[];
}

export async function browse(p: BrowseParams) {
  const q = `query ($page:Int,$perPage:Int,$search:String,$genres:[String],$year:Int,$season:MediaSeason,$format:MediaFormat,$status:MediaStatus,$sort:[MediaSort],$notIn:[Int],$ids:[Int],$type:MediaType,$notGenres:[String],$tags:[String],$country:CountryCode,$source:MediaSource,$minScore:Int,$started:String) {
    Page(page:$page, perPage:$perPage) {
      pageInfo { hasNextPage currentPage }
      media(type:$type, isAdult:false, genre_not_in:$notGenres, tag_in:$tags, countryOfOrigin:$country, source:$source, averageScore_greater:$minScore, startDate_like:$started, search:$search, genre_in:$genres, seasonYear:$year, season:$season,
            format:$format, status:$status, sort:$sort, id_not_in:$notIn, id_in:$ids) { ${CARD} }
    }
  }`;
  const vars: Record<string, unknown> = {
    type: p.type ?? "ANIME",
    page: p.page ?? 1,
    perPage: p.perPage ?? 24,
    sort: p.sort ?? (p.search ? ["SEARCH_MATCH"] : ["POPULARITY_DESC"]),
  };
  if (p.search) vars.search = p.search;
  if (p.genres?.length) vars.genres = p.genres;
  // Manga has no season year, so match on the start date instead.
  if (p.year && p.type === "MANGA") vars.started = `${p.year}%`;
  else if (p.year) vars.year = p.year;
  if (p.notGenres?.length) vars.notGenres = p.notGenres;
  if (p.tags?.length) vars.tags = p.tags;
  if (p.country) vars.country = p.country;
  if (p.source) vars.source = p.source;
  if (p.minScore) vars.minScore = p.minScore - 1;
  if (p.season) vars.season = p.season;
  if (p.format) vars.format = p.format;
  if (p.status) vars.status = p.status;
  if (p.excludeIds?.length) vars.notIn = p.excludeIds;
  if (p.ids?.length) vars.ids = p.ids;
  const data = await anilist<{ Page: { pageInfo: { hasNextPage: boolean; currentPage: number }; media: MediaCard[] } }>(q, vars, LIVE_TTL);
  return data.Page;
}

export async function getMedia(id: number, anyType = false): Promise<MediaDetail | null> {
  const q = `query ($id:Int${anyType ? "" : ",$type:MediaType=ANIME"}) { Media(id:$id${anyType ? "" : ",type:$type"}) {
    ${CARD}
    description(asHtml:false) meanScore source siteUrl
    endDate { year month day }
    trailer { id site }
    tags { name rank isMediaSpoiler isGeneralSpoiler category }
    allStudios: studios { nodes { name isAnimationStudio } }
    relations { edges { relationType(version:2) node { ${CARD} type } } }
    recommendations(sort:RATING_DESC, perPage:12) { nodes { rating mediaRecommendation { ${CARD} } } }
  } }`;
  try {
    const data = await anilist<{ Media: MediaDetail & { allStudios: MediaDetail["studios"] } }>(q, { id }, LIVE_TTL);
    const { allStudios, ...rest } = data.Media;
    const m: MediaDetail = { ...rest, studios: allStudios };
    // The tracker and AI only deal in anime; detail pages show every relation.
    if (!anyType) m.relations.edges = m.relations.edges.filter((e) => (e.node as { type?: string }).type === "ANIME");
    return m;
  } catch (e) {
    if (e instanceof AniListError && /not found/i.test(e.message)) return null;
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Characters & voice actors
// ---------------------------------------------------------------------------
export interface Staff { id: number; name: { full: string | null; native: string | null }; image: { large: string | null }; languageV2: string | null; siteUrl: string }
export interface Character {
  id: number;
  name: { full: string | null; native: string | null; alternative: string[]; alternativeSpoiler: string[] };
  image: { large: string | null };
  description: string | null;
  gender: string | null;
  age: string | null;
  bloodType: string | null;
  dateOfBirth: { year: number | null; month: number | null; day: number | null };
  siteUrl: string;
}
export interface CharacterEdge { role: "MAIN" | "SUPPORTING" | "BACKGROUND"; node: Character; japanese: Staff[]; english: Staff[] }

const STAFF = "id name { full native } image { large } languageV2 siteUrl";

export async function getCharacters(id: number, page = 1, perPage = 25) {
  const q = `query ($id:Int, $page:Int, $perPage:Int) { Media(id:$id) { id
    characters(page:$page, perPage:$perPage, sort:[ROLE, RELEVANCE, ID]) {
      pageInfo { hasNextPage currentPage }
      edges {
        role
        node { id name { full native alternative alternativeSpoiler } image { large } description(asHtml:false)
               gender age bloodType dateOfBirth { year month day } siteUrl }
        japanese: voiceActors(language:JAPANESE, sort:[RELEVANCE, ID]) { ${STAFF} }
        english: voiceActors(language:ENGLISH, sort:[RELEVANCE, ID]) { ${STAFF} }
      }
    } } }`;
  const data = await anilist<{ Media: { characters: { pageInfo: { hasNextPage: boolean; currentPage: number }; edges: CharacterEdge[] } } | null }>(
    q, { id, page, perPage }, 6 * 3600 * 1000,
  );
  return data.Media?.characters ?? { pageInfo: { hasNextPage: false, currentPage: page }, edges: [] };
}

export async function getMediaWithTags(ids: number[]) {
  if (!ids.length) return [] as (MediaCard & { tags: Tag[] })[];
  const out: (MediaCard & { tags: Tag[] })[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const q = `query ($ids:[Int]) { Page(perPage:50) { media(id_in:$ids, type:ANIME) { ${CARD} tags { name rank isMediaSpoiler isGeneralSpoiler category } } } }`;
    const data = await anilist<{ Page: { media: (MediaCard & { tags: Tag[] })[] } }>(q, { ids: ids.slice(i, i + 50) });
    out.push(...data.Page.media);
  }
  return out;
}

export async function getRecommendationsFor(id: number) {
  const q = `query ($id:Int) { Media(id:$id) { id recommendations(sort:RATING_DESC, perPage:15) {
    nodes { rating mediaRecommendation { ${CARD} tags { name rank isMediaSpoiler isGeneralSpoiler category } } } } } }`;
  const data = await anilist<{ Media: { recommendations: { nodes: { rating: number; mediaRecommendation: (MediaCard & { tags: Tag[] }) | null }[] } } }>(q, { id }, 6 * 3600 * 1000);
  return data.Media.recommendations.nodes.filter((n) => n.mediaRecommendation);
}

export async function getGenres(): Promise<string[]> {
  const data = await anilist<{ GenreCollection: string[] }>(`{ GenreCollection }`, {}, 24 * 3600 * 1000);
  return data.GenreCollection.filter((g) => g !== "Hentai");
}

export function currentSeason(d = new Date()): { season: string; year: number } {
  const m = d.getUTCMonth();
  const season = m < 3 ? "WINTER" : m < 6 ? "SPRING" : m < 9 ? "SUMMER" : "FALL";
  return { season, year: d.getUTCFullYear() };
}

export function nextSeason(d = new Date()) {
  const order = ["WINTER", "SPRING", "SUMMER", "FALL"];
  const { season, year } = currentSeason(d);
  const i = order.indexOf(season);
  return i === 3 ? { season: "WINTER", year: year + 1 } : { season: order[i + 1], year };
}
