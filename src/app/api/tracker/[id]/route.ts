import { ok, fail, withUser } from "@/lib/api";
import { getEntry, removeEntry, updateEntry } from "@/lib/tracker";
import { ALL_STATUSES, type EntryPatch } from "@/lib/types";

type P = { params: Promise<{ id: string }> };

const FIELDS = ["status", "progress", "score", "notes", "review", "rewatch_count", "favourite", "started_at", "completed_at"] as const;

export const PATCH = withUser(async ({ supabase, user }, req: Request, { params }: P) => {
  const { id } = await params;
  const body = await req.json();
  const patch: EntryPatch = {};
  if (body.op === "increment") {
    const cur = await getEntry(supabase, user.id, id);
    if (!cur) return fail("Entry not found", 404);
    patch.progress = cur.progress + (Number(body.by) || 1);
  } else {
    for (const f of FIELDS) if (f in body) (patch as Record<string, unknown>)[f] = body[f] === "" ? null : body[f];
  }
  if (patch.status && !ALL_STATUSES.includes(patch.status)) return fail("Invalid status");
  if (patch.progress !== undefined && (typeof patch.progress !== "number" || patch.progress < 0)) return fail("Invalid progress");
  if (patch.score !== undefined && patch.score !== null && (typeof patch.score !== "number" || patch.score < 0 || patch.score > 10)) return fail("Score must be between 0 and 10");
  if (patch.rewatch_count !== undefined && (!Number.isInteger(patch.rewatch_count) || patch.rewatch_count < 0)) return fail("Invalid rewatch count");
  const res = await updateEntry(supabase, user.id, id, patch);
  return ok({ entry: res.entry, autoCompleted: res.autoCompleted });
});

export const DELETE = withUser(async ({ supabase, user }, _req: Request, { params }: P) => {
  const { id } = await params;
  await removeEntry(supabase, user.id, id);
  return ok({ ok: true });
});
