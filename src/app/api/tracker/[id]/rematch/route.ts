import { ok, fail, withUser } from "@/lib/api";
import { rematchEntry } from "@/lib/tracker";

export const POST = withUser(async ({ supabase, user }, req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { anilist_id } = await req.json();
  if (!Number.isInteger(anilist_id)) return fail("anilist_id is required");
  return ok({ entry: await rematchEntry(supabase, user.id, id, anilist_id) });
});
