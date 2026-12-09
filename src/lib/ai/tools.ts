import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browse, cleanDescription, displayTitle, getMedia, type MediaCard } from "../anilist";
import { addEntry, getEntry, listEntries, updateEntry } from "../tracker";
import { aiChangeNeedsConfirmation } from "../tracker-rules";
import { tasteMatches } from "../recommend";
import { computeStats } from "../stats";
import { ALL_STATUSES, STATUS_LABEL, type EntryPatch, type EntryStatus, type EntryWithMedia, type Profile } from "../types";

export interface ToolCtx {
  db: SupabaseClient;
  userId: string;
  conversationId: string;
  profile: Profile;
  /** Called when the tracker changed or a confirmation is required, so the UI can react. */
  emit: (event: Record<string, unknown>) => void;
}

const statusEnum = [...ALL_STATUSES];

export const TOOL_DEFS: Anthropic.Tool[] = [
  {
    name: "get_my_list",
    description:
      "Read the user's anime tracker. Always call this (or rely on the tracker snapshot in the system prompt) before recommending, and to find entry ids before changing anything. Filter by status and/or a title query (matches English, romaji and the user's own title).",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", enum: statusEnum, description: "Optional status filter" },
        query: { type: "string", description: "Optional case-insensitive title search" },
        include_notes: { type: "boolean", description: "Include notes and reviews (default true)" },
      },
    },
  },
  {
    name: "get_my_stats",
    description: "Compute the user's statistics from saved data: totals, episodes, watch time, mean score, top genres, recent activity.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "search_anime",
    description:
      "Search the AniList database by title (English, romaji or alternative titles). Use this to verify that any title you mention exists and to get its id, episodes, status and year. Results include whether the user already has it on their list.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 10 },
      },
      required: ["query"],
    },
  },
  {
    name: "get_anime_details",
    description:
      "Full AniList metadata for one anime by id: synopsis, studios, episodes, airing status, next airing episode, related entries (sequels/prequels) and non-spoiler tags. Use for questions about a specific title, sequels, or episode counts.",
    input_schema: { type: "object", properties: { anilist_id: { type: "integer" } }, required: ["anilist_id"] },
  },
  {
    name: "get_taste_matches",
    description:
      "Candidates from AniTrack's taste-match engine, already excluding everything on the user's list (completed, watching, planned, not watched, not interested). Use as the verified candidate pool for recommendations, then apply your own judgement against the user's preferences.",
    input_schema: { type: "object", properties: { limit: { type: "integer", minimum: 5, maximum: 30 } } },
  },
  {
    name: "update_list_entry",
    description:
      "Change an existing entry on the user's list. Requires the entry_id from get_my_list. Use progress_delta for 'I watched 2 more episodes'. Reaching the final episode of a finished title auto-completes it. Changes that would overwrite an existing score/notes/review, lower progress, or move a Completed title elsewhere are NOT applied immediately: the user gets a confirmation card instead.",
    input_schema: {
      type: "object",
      properties: {
        entry_id: { type: "string" },
        status: { type: "string", enum: statusEnum },
        progress: { type: "integer", minimum: 0 },
        progress_delta: { type: "integer", description: "Add this many episodes to current progress" },
        score: { type: "number", minimum: 0, maximum: 10, description: "Score out of 10 (0.5 steps allowed)" },
        notes: { type: "string" },
        review: { type: "string" },
        favourite: { type: "boolean" },
        rewatch_count: { type: "integer", minimum: 0 },
        started_at: { type: "string", description: "YYYY-MM-DD" },
        completed_at: { type: "string", description: "YYYY-MM-DD" },
      },
      required: ["entry_id"],
    },
  },
  {
    name: "add_to_list",
    description:
      "Add an anime to the user's list. Requires an anilist_id from search_anime (never guess ids). If the search returned several plausible titles (e.g. different seasons), ask the user which one first.",
    input_schema: {
      type: "object",
      properties: {
        anilist_id: { type: "integer" },
        status: { type: "string", enum: statusEnum },
        progress: { type: "integer", minimum: 0 },
        score: { type: "number", minimum: 0, maximum: 10 },
      },
      required: ["anilist_id", "status"],
    },
  },
  {
    name: "remove_from_list",
    description: "Request removal of an entry from the user's list. This never deletes directly: it shows the user a confirmation card.",
    input_schema: { type: "object", properties: { entry_id: { type: "string" }, reason: { type: "string" } }, required: ["entry_id"] },
  },
];

const fmtEntry = (e: EntryWithMedia, withNotes = true) => ({
  entry_id: e.id,
  anilist_id: e.anilist_id,
  title: e.media?.title ?? e.title,
  imported_as: e.media && e.media.title !== e.title ? e.title : undefined,
  status: STATUS_LABEL[e.status],
  progress: e.media?.episodes ? `${e.progress}/${e.media.episodes}` : `${e.progress}/?`,
  score: e.score,
  favourite: e.favourite || undefined,
  rewatches: e.rewatch_count || undefined,
  year: e.media?.season_year ?? undefined,
  airing_status: e.media?.status ?? undefined,
  genres: e.media?.genres?.join(", ") || undefined,
  started: e.started_at ?? undefined,
  completed: e.completed_at ?? undefined,
  last_updated: e.updated_at.slice(0, 10),
  notes: withNotes ? e.notes ?? undefined : undefined,
  review: withNotes ? e.review ?? undefined : undefined,
  import_note: e.import_note ?? undefined,
  match_state: e.match_state !== "matched" ? e.match_state : undefined,
});

const card = (m: MediaCard, mine?: EntryWithMedia) => ({
  anilist_id: m.id,
  title: displayTitle(m.title),
  romaji: m.title.romaji,
  format: m.format,
  year: m.seasonYear ?? m.startDate?.year ?? null,
  season: m.season,
  episodes: m.episodes ?? "unknown",
  status: m.status,
  community_score: m.averageScore ? `${m.averageScore}/100` : "unavailable",
  genres: m.genres.join(", "),
  studio: m.studios?.nodes?.[0]?.name ?? "unavailable",
  next_episode: m.nextAiringEpisode ? { episode: m.nextAiringEpisode.episode, airs_at: new Date(m.nextAiringEpisode.airingAt * 1000).toISOString() } : undefined,
  on_my_list: mine ? STATUS_LABEL[mine.status] : "no",
  url: `https://anilist.co/anime/${m.id}`,
});

async function createPending(ctx: ToolCtx, kind: "update" | "remove" | "add", payload: unknown, summary: string) {
  const { data, error } = await ctx.db
    .from("pending_actions")
    .insert({ user_id: ctx.userId, conversation_id: ctx.conversationId, kind, payload, summary })
    .select("id, kind, summary, state")
    .single();
  if (error) throw new Error(error.message);
  ctx.emit({ type: "action", action: data });
  return data.id as string;
}

export async function runTool(name: string, input: Record<string, unknown>, ctx: ToolCtx): Promise<unknown> {
  const { db, userId } = ctx;
  switch (name) {
    case "get_my_list": {
      let entries = await listEntries(db, userId);
      if (input.status) entries = entries.filter((e) => e.status === input.status);
      if (input.query) {
        const q = String(input.query).toLowerCase();
        entries = entries.filter((e) =>
          [e.title, e.media?.title, (e.media as unknown as { data?: { title?: { romaji?: string } } })?.data?.title?.romaji]
            .filter(Boolean)
            .some((t) => String(t).toLowerCase().includes(q)),
        );
      }
      return { count: entries.length, entries: entries.map((e) => fmtEntry(e, input.include_notes !== false)) };
    }
    case "get_my_stats": {
      const entries = await listEntries(db, userId);
      const { data } = await db.from("activity").select("created_at, episodes, kind").eq("user_id", userId);
      const s = computeStats(entries, data ?? []);
      return { ...s.totals, top_genres: s.genres.slice(0, 8), top_rated: s.topRated, recent_months: s.monthlyActivity.slice(-4) };
    }
    case "search_anime": {
      const page = await browse({ search: String(input.query), perPage: Math.min(Number(input.limit ?? 6), 10) });
      const entries = await listEntries(db, userId);
      return {
        results: page.media.map((m) => card(m, entries.find((e) => e.anilist_id === m.id))),
        note: page.media.length ? undefined : "No AniList results. Do not invent details for this title.",
      };
    }
    case "get_anime_details": {
      const m = await getMedia(Number(input.anilist_id));
      if (!m) return { error: "No anime with that id on AniList." };
      const entries = await listEntries(db, userId);
      const spoilersOk = ctx.profile.spoiler_level === "all";
      return {
        ...card(m, entries.find((e) => e.anilist_id === m.id)),
        synopsis: cleanDescription(m.description).slice(0, 1500),
        source_material: m.source,
        start_date: m.startDate,
        end_date: m.endDate,
        studios: (m.studios?.nodes ?? []).filter((s) => s.isAnimationStudio).map((s) => s.name),
        tags: m.tags.filter((t) => spoilersOk || !(t.isMediaSpoiler || t.isGeneralSpoiler)).slice(0, 15).map((t) => `${t.name} (${t.rank}%)`),
        related: m.relations.edges.map((e) => ({
          relation: e.relationType,
          anilist_id: e.node.id,
          title: displayTitle(e.node.title),
          format: e.node.format,
          status: e.node.status,
          year: e.node.seasonYear,
          episodes: e.node.episodes,
          on_my_list: entries.find((x) => x.anilist_id === e.node.id) ? STATUS_LABEL[entries.find((x) => x.anilist_id === e.node.id)!.status] : "no",
        })),
      };
    }
    case "get_taste_matches": {
      const entries = await listEntries(db, userId);
      const res = await tasteMatches(entries, ctx.profile.preferences, Number(input.limit ?? 20));
      return {
        based_on: res.basis,
        candidates: res.matches.map((m) => ({ ...card(m.media), match: m.match, reasons: m.reasons, cautions: m.cautions, top_tags: m.topTags })),
        sequels_of_watched: res.continuations.map((m) => card(m.media)),
      };
    }
    case "update_list_entry": {
      const entry = await getEntry(db, userId, String(input.entry_id));
      if (!entry) return { error: "No entry with that id. Call get_my_list to find the right entry_id." };
      const patch: EntryPatch = {};
      for (const k of ["status", "progress", "score", "notes", "review", "favourite", "rewatch_count", "started_at", "completed_at"] as const) {
        if (input[k] !== undefined) (patch as Record<string, unknown>)[k] = input[k];
      }
      if (typeof input.progress_delta === "number") patch.progress = entry.progress + input.progress_delta;
      if (patch.status && !ALL_STATUSES.includes(patch.status as EntryStatus)) return { error: "Invalid status" };
      const title = entry.media?.title ?? entry.title;
      const risk = aiChangeNeedsConfirmation(entry, patch);
      if (risk) {
        const id = await createPending(ctx, "update", { entry_id: entry.id, patch }, `Update “${title}”: ${describePatch(patch)}. ${risk}`);
        return { status: "awaiting_user_confirmation", action_id: id, reason: risk, message: "A confirmation card was shown to the user. Tell them to confirm it; do not claim the change is done." };
      }
      const res = await updateEntry(db, userId, entry.id, patch, "ai");
      ctx.emit({ type: "tracker_changed" });
      return {
        status: "applied",
        entry: fmtEntry(res.entry, false),
        auto_completed: res.autoCompleted || undefined,
        note: patch.progress !== undefined && res.entry.progress !== patch.progress ? `Progress was capped at the known episode count (${res.entry.progress}).` : undefined,
      };
    }
    case "add_to_list": {
      const status = String(input.status) as EntryStatus;
      if (!ALL_STATUSES.includes(status)) return { error: "Invalid status" };
      try {
        const e = await addEntry(db, userId, Number(input.anilist_id), {
          status,
          progress: input.progress as number | undefined,
          score: input.score as number | undefined,
        }, "ai");
        ctx.emit({ type: "tracker_changed" });
        return { status: "applied", entry: fmtEntry(e, false) };
      } catch (err) {
        return { error: (err as Error).message };
      }
    }
    case "remove_from_list": {
      const entry = await getEntry(db, userId, String(input.entry_id));
      if (!entry) return { error: "No entry with that id." };
      const title = entry.media?.title ?? entry.title;
      const id = await createPending(ctx, "remove", { entry_id: entry.id }, `Remove “${title}” (${STATUS_LABEL[entry.status]}) from your list${input.reason ? ` — ${input.reason}` : ""}.`);
      return { status: "awaiting_user_confirmation", action_id: id, message: "A confirmation card was shown. The entry is NOT removed until the user confirms." };
    }
    default:
      return { error: `Unknown tool ${name}` };
  }
}

export function describePatch(p: EntryPatch): string {
  const parts: string[] = [];
  if (p.status) parts.push(`status → ${STATUS_LABEL[p.status]}`);
  if (p.progress !== undefined) parts.push(`progress → ${p.progress}`);
  if (p.score !== undefined) parts.push(`score → ${p.score ?? "none"}`);
  if (p.notes !== undefined) parts.push("notes updated");
  if (p.review !== undefined) parts.push("review updated");
  if (p.favourite !== undefined) parts.push(p.favourite ? "add to favourites" : "remove from favourites");
  if (p.rewatch_count !== undefined) parts.push(`rewatches → ${p.rewatch_count}`);
  return parts.join(", ") || "no changes";
}
