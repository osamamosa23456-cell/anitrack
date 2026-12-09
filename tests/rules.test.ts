import { test } from "node:test";
import assert from "node:assert/strict";
import { resolvePatch, aiChangeNeedsConfirmation, canAutoComplete } from "../src/lib/tracker-rules.ts";
import { matchConfidence } from "../src/lib/match.ts";
import { computeStats } from "../src/lib/stats.ts";
import { SEED_ENTRIES } from "../src/lib/seed-data.ts";

const base = { status: "WATCHING" as const, progress: 10, score: null, started_at: "2026-01-01", completed_at: null, rewatch_count: 0 };
const finished = { episodes: 12, status: "FINISHED" as const };
const airing = { episodes: 12, status: "RELEASING" as const };

test("reaching the final episode of a finished show auto-completes", () => {
  const r = resolvePatch(base, { progress: 12 }, finished, "2026-12-09");
  assert.equal(r.changes.status, "COMPLETED");
  assert.equal(r.changes.completed_at, "2026-12-09");
  assert.equal(r.autoCompleted, true);
  assert.equal(r.episodesDelta, 2);
});

test("airing or unknown-length shows never auto-complete", () => {
  assert.equal(resolvePatch(base, { progress: 12 }, airing).changes.status, undefined);
  assert.equal(resolvePatch(base, { progress: 40 }, { episodes: null, status: "FINISHED" }).changes.status, undefined);
  assert.equal(resolvePatch(base, { progress: 40 }, null).changes.status, undefined);
  assert.equal(canAutoComplete(airing), false);
});

test("progress is clamped to the episode count and to zero", () => {
  assert.equal(resolvePatch(base, { progress: 99 }, finished).changes.progress, 12);
  assert.equal(resolvePatch(base, { progress: -3 }, finished).changes.progress, 0);
});

test("progress on a planned / needs-confirmation entry moves it to Watching", () => {
  const r = resolvePatch({ ...base, status: "PLANNING", progress: 0, started_at: null }, { progress: 1 }, finished, "2026-12-09");
  assert.equal(r.changes.status, "WATCHING");
  assert.equal(r.changes.started_at, "2026-12-09");
  assert.equal(resolvePatch({ ...base, status: "NEEDS_CONFIRMATION", progress: 6 }, { progress: 7 }, airing).changes.status, "WATCHING");
});

test("manually completing fills progress when the count is known", () => {
  const r = resolvePatch(base, { status: "COMPLETED" }, finished, "2026-12-09");
  assert.equal(r.changes.progress, 12);
  assert.equal(r.changes.completed_at, "2026-12-09");
});

test("scores keep half points and are clamped", () => {
  assert.equal(resolvePatch(base, { score: 6.5 }, finished).changes.score, 6.5);
  assert.equal(resolvePatch(base, { score: 12 }, finished).changes.score, 10);
});

test("AI must ask before overwriting scores or downgrading completed", () => {
  assert.ok(aiChangeNeedsConfirmation({ ...base, score: 8 }, { score: 7 }));
  assert.equal(aiChangeNeedsConfirmation({ ...base, score: null }, { score: 7 }), null);
  assert.ok(aiChangeNeedsConfirmation({ ...base, status: "COMPLETED" }, { status: "DROPPED" }));
  assert.ok(aiChangeNeedsConfirmation(base, { progress: 3 }));
  assert.equal(aiChangeNeedsConfirmation(base, { progress: 11 }), null);
});

test("title matching", () => {
  const m = (english: string | null, romaji: string, synonyms: string[] = []) => ({ title: { english, romaji, native: null }, synonyms });
  assert.equal(matchConfidence(["Solo Leveling", "Ore dake Level Up na Ken"], m("Solo Leveling", "Ore dake Level Up na Ken")), "high");
  assert.equal(matchConfidence(["Re:Zero − Starting Life in Another World"], m("Re:ZERO -Starting Life in Another World-", "Re:Zero kara Hajimeru Isekai Seikatsu")), "high");
  assert.equal(matchConfidence(["Helck"], m("Helck", "Helck")), "high");
  assert.equal(matchConfidence(["Blue Box"], m("Haikyu!!", "Haikyuu!!")), "low");
});

test("seed history matches the brief", () => {
  const completed = SEED_ENTRIES.filter((s) => s.status === "COMPLETED");
  assert.equal(completed.length, 28);
  const jack = SEED_ENTRIES.find((s) => s.title.startsWith("Jack-of-All-Trades"))!;
  assert.equal(jack.score, 8);
  assert.equal(SEED_ENTRIES.find((s) => s.title.startsWith("The Wrong Way"))!.score, 6.5);
  const scored = SEED_ENTRIES.filter((s) => s.score !== undefined).map((s) => s.title);
  assert.equal(scored.length, 2, "no invented ratings");
  const e86 = SEED_ENTRIES.find((s) => s.title.startsWith("86"))!;
  assert.equal(e86.status, "NEEDS_CONFIRMATION");
  assert.equal(e86.progress, 6);
  for (const t of ["SPY x FAMILY", "Oresuki", "My Tiny Senpai", "High School DxD", "Inuyasha"]) {
    const s = SEED_ENTRIES.find((x) => x.title === t)!;
    assert.ok(s.status === "NOT_WATCHED" || s.status === "NOT_INTERESTED", t);
  }
  assert.equal(SEED_ENTRIES.find((s) => s.title === "My Tiny Senpai")!.status, "NOT_INTERESTED");
});

test("stats are computed from entries", () => {
  const mk = (over: Record<string, unknown>) => ({
    id: Math.random().toString(), user_id: "u", anilist_id: 1, title: "x", search_query: null, match_state: "matched", status: "COMPLETED",
    progress: 12, score: null, notes: null, review: null, rewatch_count: 0, favourite: false, started_at: null, completed_at: null,
    import_note: null, created_at: "", updated_at: "",
    media: { anilist_id: 1, title: "x", episodes: 12, duration: 24, status: "FINISHED", format: "TV", season: null, season_year: 2022, genres: ["Action", "Fantasy"], cover: null },
    ...over,
  }) as never;
  const s = computeStats([
    mk({ score: 8 }),
    mk({ score: 6.5, completed_at: "2026-03-01" }),
    mk({ status: "WATCHING", progress: 3 }),
    mk({ status: "NOT_WATCHED", progress: 0 }),
  ], [{ created_at: "2026-11-02T00:00:00Z", episodes: 3, kind: "progress" }], new Date("2026-12-09"));
  assert.equal(s.totals.completed, 2);
  assert.equal(s.totals.episodes, 27);
  assert.equal(s.totals.minutes, 27 * 24);
  assert.equal(s.totals.meanScore, 7.25);
  assert.equal(s.totals.excluded, 1);
  assert.equal(s.genres[0].count, 3);
  assert.equal(s.undatedCompletions, 1);
  assert.equal(s.monthlyActivity.find((m) => m.month === "2026-11")!.episodes, 3);
});

import { parseCharacterDescription, formatBirthday } from "../src/lib/character-text.ts";

test("character descriptions hide spoilers", () => {
  const r = parseCharacterDescription("__Height:__ 170 cm\n\nA kind girl. ~!She is secretly the demon lord.!~ She likes tea. ~!Dies in episode 12!~");
  assert.equal(r.spoilers.length, 2);
  assert.equal(r.spoilers[0], "She is secretly the demon lord.");
  assert.ok(!r.markdown.includes("demon lord"));
  assert.ok(r.markdown.includes("[spoiler](#spoiler-0)"));
  assert.ok(r.markdown.includes("__Height:__ 170 cm"));
  const unclosed = parseCharacterDescription("Intro. ~!Secret with no end");
  assert.equal(unclosed.spoilers[0], "Secret with no end");
  assert.ok(!unclosed.markdown.includes("Secret"));
  assert.equal(parseCharacterDescription(null).markdown, "");
  assert.equal(formatBirthday({ year: null, month: 3, day: 14 }), "14 March");
  assert.equal(formatBirthday(null), null);
});
