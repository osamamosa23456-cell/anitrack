import { ok, publicRoute } from "@/lib/api";
import { browse } from "@/lib/anilist";

const SORTS = new Set(["POPULARITY_DESC", "TRENDING_DESC", "SCORE_DESC", "START_DATE_DESC", "SEARCH_MATCH", "FAVOURITES_DESC", "TITLE_ROMAJI", "START_DATE", "UPDATED_AT_DESC"]);

export const GET = publicRoute(async (req: Request) => {
  const u = new URL(req.url).searchParams;
  const sort = u.get("sort");
  const page = await browse({
    type: u.get("type") === "MANGA" ? "MANGA" : "ANIME",
    notGenres: u.get("notGenres")?.split(",").filter(Boolean),
    tags: u.get("tags")?.split(",").filter(Boolean),
    country: u.get("country") || undefined,
    source: u.get("source") || undefined,
    minScore: Number(u.get("minScore")) || undefined,
    search: u.get("q") || undefined,
    genres: u.get("genres")?.split(",").filter(Boolean),
    year: u.get("year") ? Number(u.get("year")) : undefined,
    season: u.get("season") || undefined,
    format: u.get("format") || undefined,
    status: u.get("status") || undefined,
    sort: sort && SORTS.has(sort) ? [sort] : undefined,
    page: Number(u.get("page") ?? 1),
    perPage: Math.min(Number(u.get("perPage") ?? 24), 50),
  });
  return ok(page);
});
