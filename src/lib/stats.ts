// Statistics computed from the user's saved tracker data (pure; unit-tested).
import type { EntryWithMedia } from "./types.ts";

export interface ActivityRow { created_at: string; episodes: number; kind: string }

export interface Stats {
  totals: {
    completed: number;
    watching: number;
    planning: number;
    paused: number;
    dropped: number;
    needsConfirmation: number;
    excluded: number;
    episodes: number;
    minutes: number;
    minutesKnown: boolean;
    meanScore: number | null;
    scored: number;
    favourites: number;
  };
  topRated: { id: string; title: string; score: number; anilist_id: number | null; cover: string | null }[];
  genres: { name: string; count: number; meanScore: number | null }[];
  byReleaseYear: { year: number; count: number }[];
  byCompletionYear: { year: number; count: number }[];
  statusBreakdown: { name: string; value: number }[];
  scoreDistribution: { score: string; count: number }[];
  monthlyActivity: { month: string; episodes: number; events: number }[];
  formats: { name: string; count: number }[];
  undatedCompletions: number;
}

const WATCHED = new Set(["WATCHING", "COMPLETED", "PAUSED", "DROPPED", "NEEDS_CONFIRMATION"]);

export function computeStats(entries: EntryWithMedia[], activity: ActivityRow[], now = new Date()): Stats {
  const watched = entries.filter((e) => WATCHED.has(e.status));
  const count = (s: string) => entries.filter((e) => e.status === s).length;

  let episodes = 0;
  let minutes = 0;
  let missingDuration = 0;
  for (const e of watched) {
    const eps = e.progress + e.rewatch_count * (e.media?.episodes ?? 0);
    episodes += eps;
    if (e.media?.duration) minutes += eps * e.media.duration;
    else if (eps > 0) missingDuration++;
  }

  const scoredEntries = entries.filter((e) => e.score !== null && WATCHED.has(e.status));
  const meanScore = scoredEntries.length
    ? Math.round((scoredEntries.reduce((a, e) => a + (e.score ?? 0), 0) / scoredEntries.length) * 100) / 100
    : null;

  const genreMap = new Map<string, { count: number; scores: number[] }>();
  for (const e of watched) {
    for (const g of e.media?.genres ?? []) {
      const cur = genreMap.get(g) ?? { count: 0, scores: [] };
      cur.count++;
      if (e.score !== null) cur.scores.push(e.score);
      genreMap.set(g, cur);
    }
  }
  const genres = [...genreMap.entries()]
    .map(([name, v]) => ({
      name,
      count: v.count,
      meanScore: v.scores.length ? Math.round((v.scores.reduce((a, b) => a + b, 0) / v.scores.length) * 10) / 10 : null,
    }))
    .sort((a, b) => b.count - a.count);

  const yearMap = new Map<number, number>();
  for (const e of watched) {
    const y = e.media?.season_year;
    if (y) yearMap.set(y, (yearMap.get(y) ?? 0) + 1);
  }
  const byReleaseYear = [...yearMap.entries()].sort((a, b) => a[0] - b[0]).map(([year, count]) => ({ year, count }));

  const compMap = new Map<number, number>();
  let undatedCompletions = 0;
  for (const e of entries.filter((x) => x.status === "COMPLETED")) {
    if (e.completed_at) {
      const y = Number(e.completed_at.slice(0, 4));
      compMap.set(y, (compMap.get(y) ?? 0) + 1);
    } else undatedCompletions++;
  }
  const byCompletionYear = [...compMap.entries()].sort((a, b) => a[0] - b[0]).map(([year, c]) => ({ year, count: c }));

  const dist = new Map<number, number>();
  for (const e of scoredEntries) {
    const bucket = Math.floor(e.score ?? 0);
    dist.set(bucket, (dist.get(bucket) ?? 0) + 1);
  }
  const scoreDistribution = Array.from({ length: 10 }, (_, i) => i + 1).map((s) => ({ score: String(s), count: dist.get(s) ?? (s === 10 ? 0 : 0) }));
  // Scores of exactly 10 floor to 10; scores below 1 go in bucket 1.
  scoreDistribution[0].count += dist.get(0) ?? 0;

  const months: { month: string; episodes: number; events: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push({ month: d.toISOString().slice(0, 7), episodes: 0, events: 0 });
  }
  for (const a of activity) {
    const m = months.find((x) => x.month === a.created_at.slice(0, 7));
    if (m) {
      m.episodes += a.episodes;
      m.events++;
    }
  }

  const fmt = new Map<string, number>();
  for (const e of watched) {
    const f = e.media?.format;
    if (f) fmt.set(f, (fmt.get(f) ?? 0) + 1);
  }

  return {
    totals: {
      completed: count("COMPLETED"),
      watching: count("WATCHING"),
      planning: count("PLANNING"),
      paused: count("PAUSED"),
      dropped: count("DROPPED"),
      needsConfirmation: count("NEEDS_CONFIRMATION") + count("NEEDS_REVIEW"),
      excluded: count("NOT_WATCHED") + count("NOT_INTERESTED"),
      episodes,
      minutes,
      minutesKnown: missingDuration === 0,
      meanScore,
      scored: scoredEntries.length,
      favourites: entries.filter((e) => e.favourite).length,
    },
    topRated: [...scoredEntries]
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      .slice(0, 5)
      .map((e) => ({ id: e.id, title: e.media?.title ?? e.title, score: e.score!, anilist_id: e.anilist_id, cover: e.media?.cover ?? null })),
    genres,
    byReleaseYear,
    byCompletionYear,
    statusBreakdown: [
      { name: "Completed", value: count("COMPLETED") },
      { name: "Watching", value: count("WATCHING") },
      { name: "Planning", value: count("PLANNING") },
      { name: "On Hold", value: count("PAUSED") },
      { name: "Dropped", value: count("DROPPED") },
      { name: "Needs Confirmation", value: count("NEEDS_CONFIRMATION") + count("NEEDS_REVIEW") },
    ].filter((s) => s.value > 0),
    scoreDistribution,
    monthlyActivity: months,
    formats: [...fmt.entries()].map(([name, c]) => ({ name, count: c })).sort((a, b) => b.count - a.count),
    undatedCompletions,
  };
}

export function formatMinutes(min: number): string {
  const days = Math.floor(min / 1440);
  const hours = Math.floor((min % 1440) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  return `${hours}h ${min % 60}m`;
}
