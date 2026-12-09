import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_PREFERENCES } from "./seed-data";
import type { Profile } from "./types";

export async function loadProfile(db: SupabaseClient, userId: string): Promise<Profile> {
  const { data } = await db.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (!data) {
    const fresh = { id: userId, preferences: DEFAULT_PREFERENCES };
    await db.from("profiles").upsert(fresh);
    return { id: userId, display_name: null, theme: "dark", spoiler_level: "none", title_language: "english", preferences: DEFAULT_PREFERENCES, imported_at: null };
  }
  const prefs = data.preferences && Object.keys(data.preferences).length ? data.preferences : DEFAULT_PREFERENCES;
  return { ...data, preferences: { ...DEFAULT_PREFERENCES, ...prefs } } as Profile;
}
