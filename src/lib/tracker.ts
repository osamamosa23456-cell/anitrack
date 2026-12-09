// Server-side tracker data layer. Every caller passes the user's Supabase
// client, so Row Level Security still applies to every query.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browse, getMediaWithTags, toCore, type MediaCard } from "./anilist";
import { resolvePatch } from "./tracker-rules";
import type { EntryPatch, EntryStatus, EntryWithMedia, ListEntry, MediaCore } from "./types";

type DB = SupabaseClient;
type Source = "app" | "ai" | "import";

const MEDIA_COLS = "anilist_id,title,episodes,duration,status,format,season,season_year,genres,cover";

export async function upsertMedia(db: DB, media: MediaCard[]) {
  if (!media.length) return;
  const rows = media.map((m) => ({ ...toCore(m), data: m, updated_at: new Date().toISOString() }));
  const { error } = await db.from("media_cache").upsert(rows, { onConflict: "anilist_id" });
  if (error) throw new Error(`Saving metadata failed: ${error.message}`);
}

export async function ensureMedia(db: DB, anilistId: number): Promise<MediaCore> {
  const { data } = await db.from("media_cache").select(MEDIA_COLS).eq("anilist_id", anilistId).maybeSingle();
  if (data) return data as MediaCore;
  const [m] = await getMediaWithTags([anilistId]);
  if (!m) throw new Error(`AniList has no anime with id ${anilistId}.`);
  await upsertMedia(db, [m]);
  return toCore(m);
}

export async function listEntries(db: DB, userId: string): Promise<EntryWithMedia[]> {
  const { data, error } = await db
    .from("list_entries")
    .select(`*, media:media_cache(${MEDIA_COLS})`)
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...r, score: r.score === null ? null : Number(r.score) })) as EntryWithMedia[];
}

export async function getEntry(db: DB, userId: string, id: string): Promise<EntryWithMedia | null> {
  const { data, error } = await db
    .from("list_entries")
    .select(`*, media:media_cache(${MEDIA_COLS})`)
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return { ...data, score: data.score === null ? null : Number(data.score) } as EntryWithMedia;
}

export async function getEntryByMedia(db: DB, userId: string, anilistId: number) {
  const { data } = await db.from("list_entries").select("id").eq("user_id", userId).eq("anilist_id", anilistId).maybeSingle();
  return data ? getEntry(db, userId, data.id) : null;
}

async function log(db: DB, userId: string, row: { entry_id?: string | null; anilist_id?: number | null; kind: string; episodes?: number; payload?: unknown; source: Source }) {
  await db.from("activity").insert({ user_id: userId, ...row });
}

export async function addEntry(
  db: DB,
  userId: string,
  anilistId: number,
  fields: EntryPatch & { status: EntryStatus },
  source: Source = "app",
): Promise<EntryWithMedia> {
  const existing = await getEntryByMedia(db, userId, anilistId);
  if (existing) throw new Error(`"${existing.media?.title ?? existing.title}" is already in your list (${existing.status}).`);
  const media = await ensureMedia(db, anilistId);
  const base = { status: "PLANNING" as EntryStatus, progress: 0, score: null, started_at: null, completed_at: null, rewatch_count: 0 };
  const { changes, episodesDelta } = resolvePatch(base, fields, media);
  const { data, error } = await db
    .from("list_entries")
    .insert({ user_id: userId, anilist_id: anilistId, title: media.title, match_state: "matched", ...fields, ...changes })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  await log(db, userId, { entry_id: data.id, anilist_id: anilistId, kind: "added", episodes: episodesDelta, payload: { status: changes.status ?? fields.status }, source });
  return (await getEntry(db, userId, data.id))!;
}

export async function updateEntry(
  db: DB,
  userId: string,
  id: string,
  patch: EntryPatch,
  source: Source = "app",
): Promise<{ entry: EntryWithMedia; autoCompleted: boolean; before: ListEntry }> {
  const before = await getEntry(db, userId, id);
  if (!before) throw new Error("That entry no longer exists.");
  const { changes, autoCompleted, episodesDelta } = resolvePatch(before, patch, before.media);
  if (Object.keys(changes).length === 0) return { entry: before, autoCompleted: false, before };
  const { error } = await db.from("list_entries").update(changes).eq("id", id).eq("user_id", userId);
  if (error) throw new Error(error.message);

  const kind = changes.status && changes.status !== before.status ? "status" : changes.progress !== undefined ? "progress" : changes.score !== undefined ? "score" : "edit";
  await log(db, userId, {
    entry_id: id,
    anilist_id: before.anilist_id,
    kind,
    episodes: episodesDelta,
    payload: { from: { status: before.status, progress: before.progress, score: before.score }, to: changes, autoCompleted },
    source,
  });
  return { entry: (await getEntry(db, userId, id))!, autoCompleted, before };
}

export async function removeEntry(db: DB, userId: string, id: string, source: Source = "app") {
  const before = await getEntry(db, userId, id);
  if (!before) throw new Error("That entry no longer exists.");
  const { error } = await db.from("list_entries").delete().eq("id", id).eq("user_id", userId);
  if (error) throw new Error(error.message);
  await log(db, userId, { anilist_id: before.anilist_id, kind: "removed", payload: { title: before.media?.title ?? before.title }, source });
  return before;
}

/** Point an entry at a different AniList title (used to fix import matches). */
export async function rematchEntry(db: DB, userId: string, id: string, anilistId: number) {
  const clash = await getEntryByMedia(db, userId, anilistId);
  if (clash && clash.id !== id) throw new Error(`"${clash.media?.title ?? clash.title}" is already in your list as a separate entry.`);
  const entry = await getEntry(db, userId, id);
  if (!entry) throw new Error("That entry no longer exists.");
  const media = await ensureMedia(db, anilistId);
  const patch: Record<string, unknown> = { anilist_id: anilistId, title: media.title, match_state: "matched" };
  if (entry.status === "COMPLETED" && media.episodes) patch.progress = media.episodes;
  else if (media.episodes && entry.progress > media.episodes) patch.progress = media.episodes;
  const { error } = await db.from("list_entries").update(patch).eq("id", id).eq("user_id", userId);
  if (error) throw new Error(error.message);
  return getEntry(db, userId, id);
}

/** Refresh cached metadata older than `maxAgeHours` (airing shows change episode counts). */
export async function refreshStaleMedia(db: DB, userId: string, maxAgeHours = 72) {
  const cutoff = new Date(Date.now() - maxAgeHours * 3600 * 1000).toISOString();
  const { data } = await db
    .from("list_entries")
    .select("anilist_id, media:media_cache!inner(updated_at)")
    .eq("user_id", userId)
    .not("anilist_id", "is", null)
    .lt("media.updated_at", cutoff)
    .limit(50);
  const ids = [...new Set((data ?? []).map((r) => r.anilist_id as number))];
  if (!ids.length) return 0;
  const page = await browse({ ids, perPage: 50, sort: ["ID"] });
  await upsertMedia(db, page.media);
  return page.media.length;
}

/** Statuses that represent a real watch history (used for exclusions and stats). */
export const ON_LIST: EntryStatus[] = ["WATCHING", "COMPLETED", "PLANNING", "PAUSED", "DROPPED", "NEEDS_CONFIRMATION"];
