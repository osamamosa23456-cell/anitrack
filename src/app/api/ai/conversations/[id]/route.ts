import { ok, fail, withUser } from "@/lib/api";

type P = { params: Promise<{ id: string }> };

export const GET = withUser(async ({ supabase, user }, _req: Request, { params }: P) => {
  const { id } = await params;
  const { data: conv } = await supabase.from("chat_conversations").select("id, title").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!conv) return fail("Conversation not found", 404);
  const [{ data: messages }, { data: actions }] = await Promise.all([
    supabase.from("chat_messages").select("id, role, content, meta, created_at").eq("conversation_id", id).order("created_at"),
    supabase.from("pending_actions").select("id, kind, summary, state, result").eq("conversation_id", id),
  ]);
  return ok({ conversation: conv, messages: messages ?? [], actions: actions ?? [] });
});

export const PATCH = withUser(async ({ supabase, user }, req: Request, { params }: P) => {
  const { id } = await params;
  const { title } = await req.json();
  if (typeof title !== "string" || !title.trim()) return fail("Title required");
  await supabase.from("chat_conversations").update({ title: title.slice(0, 80) }).eq("id", id).eq("user_id", user.id);
  return ok({ ok: true });
});

/** DELETE removes the conversation; ?clear=1 keeps it but clears its messages. */
export const DELETE = withUser(async ({ supabase, user }, req: Request, { params }: P) => {
  const { id } = await params;
  if (new URL(req.url).searchParams.get("clear")) {
    await supabase.from("chat_messages").delete().eq("conversation_id", id).eq("user_id", user.id);
    await supabase.from("pending_actions").delete().eq("conversation_id", id).eq("user_id", user.id).eq("state", "pending");
  } else {
    await supabase.from("chat_conversations").delete().eq("id", id).eq("user_id", user.id);
  }
  return ok({ ok: true });
});
