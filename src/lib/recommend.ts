// Taste-match engine: scores AniList candidates against a tag profile built
// from YOUR tracker (reference titles, high scores, drops). Deterministic and
// explainable; the Ask AI assistant can then reason further on top of it.
import "server-only";
import { anilist, getMediaWithTags, getRecommendationsFor, type MediaCard, type Tag } from "./anilist";
import { norm } from "./match";
import type { EntryWithMedia, Preferences } from "./types";

type Candidate = MediaCard & { tags: Tag[] };

export interface TasteMatch {
  media: MediaCard;
  match: number; // 0-100
  reasons: string[];
  cautions: string[];
  recommendedBy: string[];
  topTags: string[];
}

const TAGS_FIELD = "tags { name rank isMediaSpoiler isGeneralSpoiler category }";
const CARD = `id title { romaji english native userPreferred } synonyms coverImage { extraLarge large color } bannerImage
  format status episodes duration season seasonYear averageScore popularity genres startDate { year month day }
  nextAiringEpisode { episode airingAt } studios(isMain:true) { nodes { name } } ${TAGS_FIELD}`;

function findReferenceEntries(entries: EntryWithMedia[], prefs: Preferences) {
  const refNames = prefs.referenceAnime.map((r) => norm(r.replace(/\(.*?\)/g, "")));
  return entries.filter((e) => {
    if (!e.anilist_id) return false;
    const t = norm(e.media?.title ?? e.title);
    const own = norm(e.title);
    return refNames.some((r) => r.length >= 4 && (t.includes(r) || r.includes(t) || own.includes(r) || r.includes(own)));
  });
}

export async function tasteMatches(entries: EntryWithMedia[], prefs: Preferences, limit = 24): Promise<{ matches: TasteMatch[]; continuations: TasteMatch[]; basis: string[] }> {
  const refs = findReferenceEntries(entries, prefs);
  const liked = entries.filter((e) => e.anilist_id && ((e.score ?? 0) >= 8 || e.favourite));
  const disliked = entries.filter((e) => e.anilist_id && (e.status === "DROPPED" || (e.score !== null && e.score < 6)));

  const weights = new Map<number, number>();
  for (const e of entries) if (e.anilist_id && e.status === "COMPLETED") weights.set(e.anilist_id, 0.35);
  for (const e of liked) weights.set(e.anilist_id!, 1.5);
  for (const e of refs) weights.set(e.anilist_id!, 2.2);
  for (const e of disliked) weights.set(e.anilist_id!, -1);

  const profileMedia = await getMediaWithTags([...weights.keys()]);
  const tagWeight = new Map<string, number>();
  const genreWeight = new Map<string, number>();
  for (const m of profileMedia) {
    const w = weights.get(m.id) ?? 0;
    for (const t of m.tags) {
      if (t.isMediaSpoiler || t.rank < 40) continue;
      tagWeight.set(t.name, (tagWeight.get(t.name) ?? 0) + (w * t.rank) / 100);
    }
    for (const g of m.genres) genreWeight.set(g, (genreWeight.get(g) ?? 0) + w);
  }

  // Candidate pool: AniList community recommendations from reference/liked titles,
  // plus popular recent Action/Fantasy shows.
  const pool = new Map<number, { c: Candidate; by: Map<string, number> }>();
  const seedsForRecs = [...refs, ...liked.filter((l) => !refs.includes(l))].slice(0, 7);
  for (const s of seedsForRecs) {
    try {
      for (const n of await getRecommendationsFor(s.anilist_id!)) {
        const c = n.mediaRecommendation!;
        const slot = pool.get(c.id) ?? { c, by: new Map<string, number>() };
        slot.by.set(s.media?.title ?? s.title, n.rating);
        pool.set(c.id, slot);
      }
    } catch {
      /* AniList hiccup: continue with what we have */
    }
  }
  const from = prefs.preferredFromYear ?? 2015;
  const extra = await anilist<{ Page: { media: Candidate[] } }>(
    `query ($from:FuzzyDateInt) { Page(perPage:50) { media(type:ANIME, isAdult:false, genre_in:["Fantasy"], startDate_greater:$from,
      format_in:[TV,ONA], sort:[POPULARITY_DESC]) { ${CARD} } } }`,
    { from: from * 10000 },
    6 * 3600 * 1000,
  ).catch(() => ({ Page: { media: [] as Candidate[] } }));
  for (const c of extra.Page.media) if (!pool.has(c.id)) pool.set(c.id, { c, by: new Map() });

  const tracked = new Set(entries.map((e) => e.anilist_id).filter(Boolean) as number[]);
  const trackedTitles = entries
    .filter((e) => ["COMPLETED", "WATCHING", "PAUSED", "NEEDS_CONFIRMATION"].includes(e.status))
    .map((e) => norm(e.media?.title ?? e.title))
    .filter((t) => t.length >= 5);
  const excludedTitles = entries.filter((e) => e.status === "NOT_WATCHED" || e.status === "NOT_INTERESTED").map((e) => norm(e.title));

  const scored: (TasteMatch & { raw: number; sequelOf?: string })[] = [];
  for (const { c, by } of pool.values()) {
    if (tracked.has(c.id)) continue;
    if (!c.format || !["TV", "ONA", "TV_SHORT", "MOVIE"].includes(c.format)) continue;
    if (c.status === "NOT_YET_RELEASED") continue;
    const ct = norm(c.title.english ?? c.title.romaji ?? "");
    const cr = norm(c.title.romaji ?? "");
    if (excludedTitles.some((x) => x.length >= 4 && (ct.startsWith(x) || cr.startsWith(x)))) continue;
    const sequelOf = trackedTitles.find((t) => ct.startsWith(t) || cr.startsWith(t));

    let raw = 0;
    const tagHits: { name: string; v: number }[] = [];
    for (const t of c.tags ?? []) {
      if (t.isMediaSpoiler || t.rank < 40) continue;
      const w = tagWeight.get(t.name);
      if (w) {
        const v = (w * t.rank) / 100;
        raw += v;
        if (v > 0) tagHits.push({ name: t.name, v });
      }
    }
    for (const g of c.genres) raw += (genreWeight.get(g) ?? 0) * 0.25;

    const reasons: string[] = [];
    const cautions: string[] = [];
    const g = new Set(c.genres);
    if (g.has("Action")) { raw += 1.5; reasons.push("Action is a core genre"); }
    else cautions.push("Not tagged as Action");
    if (g.has("Romance") && !g.has("Action")) { raw -= 2; cautions.push("Romance-led rather than action-led"); }
    else if (g.has("Romance")) cautions.push("Has a romance element");
    const year = c.seasonYear ?? c.startDate?.year ?? null;
    if (year && year >= from) { raw += 1; reasons.push(`Released ${year}`); }
    else if (year) cautions.push(`Older title (${year})`);
    if (c.averageScore) raw += (c.averageScore - 65) / 10;
    const byList = [...by.entries()].sort((a, b) => b[1] - a[1]);
    if (byList.length) {
      raw += Math.min(3, byList.length * 0.8 + Math.log10(1 + byList[0][1]));
      reasons.unshift(`AniList users who liked ${byList.slice(0, 2).map((b) => b[0]).join(" and ")} recommend it`);
    }
    const topTags = tagHits.sort((a, b) => b.v - a.v).slice(0, 5).map((t) => t.name);
    if (topTags.length) reasons.push(`Shares themes you like: ${topTags.slice(0, 4).join(", ")}`);
    if (c.status === "RELEASING") cautions.push("Still airing");

    scored.push({ media: c, match: 0, raw, reasons, cautions, recommendedBy: byList.map((b) => b[0]), topTags, sequelOf });
  }

  const max = Math.max(1, ...scored.map((s) => s.raw));
  for (const s of scored) s.match = Math.max(1, Math.min(99, Math.round((s.raw / max) * 95)));
  scored.sort((a, b) => b.raw - a.raw);

  const strip = ({ raw: _r, sequelOf: _s, ...rest }: (typeof scored)[number]) => rest;
  return {
    matches: scored.filter((s) => !s.sequelOf).slice(0, limit).map(strip),
    continuations: scored.filter((s) => s.sequelOf).slice(0, 8).map(strip),
    basis: refs.map((r) => r.media?.title ?? r.title),
  };
}
