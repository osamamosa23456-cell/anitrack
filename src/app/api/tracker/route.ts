import { ok, fail, withUser } from "@/lib/api";
import { addEntry, listEntries } from "@/lib/tracker";
import { ALL_STATUSES, type EntryStatus } from "@/lib/types";

export const GET = withUser(async ({ supabase, user }) => ok({ entries: await listEntries(supabase, user.id) }));

export const POST = withUser(async ({ supabase, user }, req: Request) => {
  const body = await req.json();
  const id = Number(body.anilist_id);
  if (!Number.isInteger(id) || id <= 0) return fail("anilist_id is required");
  const status = (body.status ?? "PLANNING") as EntryStatus;
  if (!ALL_STATUSES.includes(status)) return fail("Invalid status");
  const entry = await addEntry(supabase, user.id, id, {
    status,
    progress: body.progress,
    score: body.score,
    favourite: body.favourite,
  });
  return ok({ entry });
});
