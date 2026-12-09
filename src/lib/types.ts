export const LIST_STATUSES = ["WATCHING", "COMPLETED", "PLANNING", "PAUSED", "DROPPED"] as const;
export const REVIEW_STATUSES = ["NEEDS_CONFIRMATION", "NEEDS_REVIEW"] as const;
export const EXCLUDED_STATUSES = ["NOT_WATCHED", "NOT_INTERESTED"] as const;
export const ALL_STATUSES = [...LIST_STATUSES, ...REVIEW_STATUSES, ...EXCLUDED_STATUSES] as const;

export type EntryStatus = (typeof ALL_STATUSES)[number];

export const STATUS_LABEL: Record<EntryStatus, string> = {
  WATCHING: "Watching",
  COMPLETED: "Completed",
  PLANNING: "Planning to Watch",
  PAUSED: "On Hold",
  DROPPED: "Dropped",
  NEEDS_CONFIRMATION: "Needs Confirmation",
  NEEDS_REVIEW: "Needs Review",
  NOT_WATCHED: "Not Watched",
  NOT_INTERESTED: "Not Interested",
};

export type MatchState = "matched" | "pending" | "uncertain" | "not_found";

export type MediaStatus = "FINISHED" | "RELEASING" | "NOT_YET_RELEASED" | "CANCELLED" | "HIATUS";

export interface MediaCore {
  anilist_id: number;
  title: string;
  episodes: number | null;
  duration: number | null;
  status: MediaStatus | null;
  format: string | null;
  season: string | null;
  season_year: number | null;
  genres: string[];
  cover: string | null;
}

export interface ListEntry {
  id: string;
  user_id: string;
  anilist_id: number | null;
  title: string;
  search_query: string | null;
  match_state: MatchState;
  status: EntryStatus;
  progress: number;
  score: number | null;
  notes: string | null;
  review: string | null;
  rewatch_count: number;
  favourite: boolean;
  started_at: string | null;
  completed_at: string | null;
  import_note: string | null;
  created_at: string;
  updated_at: string;
}

export type EntryWithMedia = ListEntry & { media: MediaCore | null };

export interface Preferences {
  referenceAnime: string[];
  likes: string[];
  dislikes: string[];
  romance: string;
  preferredFromYear: number | null;
  prefersMultipleSeasons: boolean;
  notes: string;
}

export interface Profile {
  id: string;
  display_name: string | null;
  theme: "dark" | "light";
  spoiler_level: "none" | "minor" | "all";
  title_language: "english" | "romaji";
  preferences: Preferences;
  imported_at: string | null;
}

/** Editable fields of an entry. */
export interface EntryPatch {
  status?: EntryStatus;
  progress?: number;
  score?: number | null;
  notes?: string | null;
  review?: string | null;
  rewatch_count?: number;
  favourite?: boolean;
  started_at?: string | null;
  completed_at?: string | null;
}
