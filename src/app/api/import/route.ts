import { ok, withUser } from "@/lib/api";
import { seedHistory } from "@/lib/importer";

export const POST = withUser(async ({ supabase, user }) => ok(await seedHistory(supabase, user.id)));
