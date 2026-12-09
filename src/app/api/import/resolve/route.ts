import { ok, withUser } from "@/lib/api";
import { resolvePending } from "@/lib/importer";

export const maxDuration = 60;
export const POST = withUser(async ({ supabase, user }) => ok(await resolvePending(supabase, user.id)));
