// Pure tracking rules (no I/O) so they can be unit-tested.
// Imports are relative with .ts extensions so `node --test` can load this file directly.
import type { EntryPatch, EntryStatus, ListEntry, MediaCore } from "./types.ts";

type RuleEntry = Pick<ListEntry, "status" | "progress" | "score" | "started_at" | "completed_at" | "rewatch_count">;
type RuleMedia = Pick<MediaCore, "episodes" | "status"> | null;

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** A title can only be auto-completed when it has finished airing and its episode count is known. */
export function canAutoComplete(media: RuleMedia): boolean {
  return Boolean(media && media.status === "FINISHED" && typeof media.episodes === "number" && media.episodes > 0);
}

export function normaliseScore(score: number | null | undefined): number | null {
  if (score === null || score === undefined || Number.isNaN(score)) return null;
  const clamped = Math.min(10, Math.max(0, score));
  return Math.round(clamped * 10) / 10;
}

/**
 * Apply a user patch to an entry and return the final set of changes to persist.
 * Rules:
 *  - progress is clamped to [0, known episode count]
 *  - reaching the final episode of a FINISHED title marks it Completed (never for airing/unknown counts)
 *  - starting progress on a Planning / review-state entry moves it to Watching
 *  - setting Completed manually fills progress (when the count is known) and the completion date
 */
export function resolvePatch(
  entry: RuleEntry,
  patch: EntryPatch,
  media: RuleMedia,
  now: string = today(),
): { changes: EntryPatch; autoCompleted: boolean; episodesDelta: number } {
  const changes: EntryPatch = { ...patch };
  let autoCompleted = false;
  const total = media?.episodes ?? null;

  if (changes.score !== undefined) changes.score = normaliseScore(changes.score);

  if (changes.progress !== undefined) {
    let p = Math.max(0, Math.floor(changes.progress));
    if (total && total > 0) p = Math.min(p, total);
    changes.progress = p;
  }

  const nextStatus: EntryStatus = changes.status ?? entry.status;
  const nextProgress = changes.progress ?? entry.progress;
  const statusExplicit = patch.status !== undefined;

  if (!statusExplicit && changes.progress !== undefined && changes.progress > entry.progress) {
    const fromIdle: EntryStatus[] = ["PLANNING", "NEEDS_CONFIRMATION", "NEEDS_REVIEW", "PAUSED", "NOT_WATCHED"];
    if (fromIdle.includes(entry.status)) changes.status = "WATCHING";
    if ((changes.status ?? entry.status) === "WATCHING" && !entry.started_at && changes.started_at === undefined) {
      changes.started_at = now;
    }
    if (canAutoComplete(media) && nextProgress === total && entry.status !== "COMPLETED") {
      changes.status = "COMPLETED";
      autoCompleted = true;
    }
  }

  const finalStatus = changes.status ?? nextStatus;
  if (finalStatus === "COMPLETED" && entry.status !== "COMPLETED") {
    if (changes.progress === undefined && total && total > 0) changes.progress = total;
    if (!entry.completed_at && changes.completed_at === undefined) changes.completed_at = now;
  }
  if (finalStatus === "WATCHING" && statusExplicit && !entry.started_at && changes.started_at === undefined) {
    changes.started_at = now;
  }

  const episodesDelta = Math.max(0, (changes.progress ?? entry.progress) - entry.progress);
  return { changes, autoCompleted, episodesDelta };
}

/** Changes the AI assistant may NOT apply without explicit user confirmation. */
export function aiChangeNeedsConfirmation(entry: RuleEntry & { notes?: string | null; review?: string | null }, patch: EntryPatch): string | null {
  if (patch.score !== undefined && entry.score !== null && patch.score !== entry.score) {
    return `This would replace your existing score of ${entry.score}/10.`;
  }
  if (patch.notes !== undefined && entry.notes && patch.notes !== entry.notes) return "This would overwrite your existing notes.";
  if (patch.review !== undefined && entry.review && patch.review !== entry.review) return "This would overwrite your existing review.";
  if (entry.status === "COMPLETED" && patch.status && patch.status !== "COMPLETED") {
    return "This would move a Completed title to another status.";
  }
  if (patch.progress !== undefined && patch.progress < entry.progress) return "This would lower your episode progress.";
  return null;
}
