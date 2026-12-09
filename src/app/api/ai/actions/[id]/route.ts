import { ok, fail, withUser } from "@/lib/api";
import { removeEntry, updateEntry } from "@/lib/tracker";
import type { EntryPatch } from "@/lib/types";

export const POST = withUser(async ({ supabase, user }, req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { decision } = await req.json();
  const { data: action } = await supabase.from("pending_actions").select("*").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!action) return fail("Action not found", 404);
  if (action.state !== "pending") return fail(`This action was already ${action.state}.`, 409);

  const finish = async (state: string, result: string) => {
    await supabase.from("pending_actions").update({ state, result, resolved_at: new Date().toISOString() }).eq("id", id);
    if (action.conversation_id) {
      await supabase.from("chat_messages").insert({
        conversation_id: action.conversation_id, user_id: user.id, role: "user",
        content: `[${state === "confirmed" ? "Confirmed" : state === "rejected" ? "Declined" : "Failed"}] ${action.summary}${state === "failed" ? ` — ${result}` : ""}`,
        meta: { system: true },
      });
    }
    return ok({ state, result });
  };

  if (decision !== "confirm") return finish("rejected", "Cancelled by user");
  try {
    if (action.kind === "remove") {
      const e = await removeEntry(supabase, user.id, action.payload.entry_id, "ai");
      return finish("confirmed", `Removed ${e.media?.title ?? e.title}`);
    }
    if (action.kind === "update") {
      const r = await updateEntry(supabase, user.id, action.payload.entry_id, action.payload.patch as EntryPatch, "ai");
      return finish("confirmed", `Updated ${r.entry.media?.title ?? r.entry.title}`);
    }
    return finish("failed", "Unsupported action");
  } catch (e) {
    return finish("failed", (e as Error).message);
  }
});
