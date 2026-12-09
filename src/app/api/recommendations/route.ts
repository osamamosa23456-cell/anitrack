import { ok, withUser } from "@/lib/api";
import { listEntries } from "@/lib/tracker";
import { tasteMatches } from "@/lib/recommend";
import { loadProfile } from "@/lib/profile";

export const maxDuration = 60;
export const GET = withUser(async ({ supabase, user }) => {
  const [entries, profile] = await Promise.all([listEntries(supabase, user.id), loadProfile(supabase, user.id)]);
  return ok(await tasteMatches(entries, profile.preferences));
});
