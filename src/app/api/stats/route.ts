import { ok, withUser } from "@/lib/api";
import { listEntries } from "@/lib/tracker";
import { computeStats } from "@/lib/stats";

export const GET = withUser(async ({ supabase, user }) => {
  const [entries, act] = await Promise.all([
    listEntries(supabase, user.id),
    supabase.from("activity").select("created_at, episodes, kind").eq("user_id", user.id)
      .gte("created_at", new Date(Date.now() - 400 * 86400000).toISOString()),
  ]);
  return ok(computeStats(entries, act.data ?? []));
});
