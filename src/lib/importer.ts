import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browse, type MediaCard } from "./anilist";
import { upsertMedia } from "./tracker";
import { DEFAULT_PREFERENCES, SEED_ENTRIES } from "./seed-data";
import { matchConfidence } from "./match";

/**
 * Step 1: insert every seed entry immediately (so the data exists even before
 * AniList matching finishes). Idempotent: runs only when profile.imported_at is null.
 */
export async function seedHistory(db: SupabaseClient, userId: string) {
  const { data: profile } = await db.from("profiles").select("imported_at, preferences").eq("id", userId).maybeSingle();
  if (profile?.imported_at) return { seeded: 0, alreadyImported: true };

  const { data: existing } = await db.from("list_entries").select("search_query").eq("user_id", userId);
  const have = new Set((existing ?? []).map((r) => r.search_query));
  const rows = SEED_ENTRIES.filter((s) => !have.has(s.query)).map((s) => ({
    user_id: userId,
    title: s.title,
    search_query: s.query,
    match_state: "pending",
    status: s.status,
    progress: s.progress ?? 0,
    score: s.score ?? null,
    notes: s.notes ?? null,
    import_note: s.importNote ?? null,
  }));
  if (rows.length) {
    const { error } = await db.from("list_entries").insert(rows);
    if (error) throw new Error(error.message);
  }
  const prefs = profile?.preferences && Object.keys(profile.preferences).length ? profile.preferences : DEFAULT_PREFERENCES;
  await db.from("profiles").upsert({ id: userId, imported_at: new Date().toISOString(), preferences: prefs });
  return { seeded: rows.length, alreadyImported: false };
}

/**
 * Step 2: match pending entries to AniList, a few at a time (AniList rate limits).
 * Called repeatedly by the client until `remaining` is 0.
 */
export async function resolvePending(db: SupabaseClient, userId: string, batch = 4) {
  const { data: pending, error } = await db
    .from("list_entries")
    .select("id, title, search_query, status, progress")
    .eq("user_id", userId)
    .eq("match_state", "pending")
    .limit(batch);
  if (error) throw new Error(error.message);

  const results: { title: string; matched: string | null; state: string }[] = [];
  for (const row of pending ?? []) {
    const seed = SEED_ENTRIES.find((s) => s.query === row.search_query);
    const query = row.search_query ?? row.title;
    let candidates: MediaCard[] = [];
    try {
      candidates = (await browse({ search: query, perPage: 6 })).media;
    } catch (e) {
      results.push({ title: row.title, matched: null, state: `error: ${(e as Error).message}` });
      break; // likely rate-limited; try again on the next call
    }
    // Take the best search match that is a series (TV or ONA); skip OVAs, specials and movies.
    const best = candidates.find((m) => ["TV", "ONA", "TV_SHORT"].includes(m.format ?? "")) ?? candidates[0];
    if (!best) {
      await db.from("list_entries").update({ match_state: "not_found" }).eq("id", row.id);
      results.push({ title: row.title, matched: null, state: "not_found" });
      continue;
    }
    const names = [row.title, query, ...(seed?.aliases ?? [])];
    const confident = matchConfidence(names, best) === "high";

    // Already in the list under the same AniList id (e.g. added manually)? Keep the manual one.
    const { data: dupe } = await db.from("list_entries").select("id").eq("user_id", userId).eq("anilist_id", best.id).maybeSingle();
    if (dupe) {
      await db.from("list_entries").update({ match_state: "uncertain", import_note: "Possible duplicate of another entry in your list — check the match." }).eq("id", row.id);
      results.push({ title: row.title, matched: null, state: "duplicate" });
      continue;
    }

    await upsertMedia(db, [best]);
    const patch: Record<string, unknown> = { anilist_id: best.id, match_state: confident ? "matched" : "uncertain" };
    if (row.status === "COMPLETED" && best.episodes) patch.progress = best.episodes;
    const { error: upErr } = await db.from("list_entries").update(patch).eq("id", row.id);
    if (upErr) throw new Error(upErr.message);
    results.push({ title: row.title, matched: best.title.english ?? best.title.romaji, state: patch.match_state as string });
  }

  const { count } = await db
    .from("list_entries")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("match_state", "pending");
  return { results, remaining: count ?? 0 };
}
