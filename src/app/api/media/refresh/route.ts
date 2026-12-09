import { ok, withUser } from "@/lib/api";
import { refreshStaleMedia } from "@/lib/tracker";

export const POST = withUser(async ({ supabase, user }) => ok({ refreshed: await refreshStaleMedia(supabase, user.id) }));
