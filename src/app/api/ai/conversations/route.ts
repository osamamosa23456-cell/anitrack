import { ok, withUser } from "@/lib/api";

export const GET = withUser(async ({ supabase, user }) => {
  const { data, error } = await supabase
    .from("chat_conversations").select("id, title, updated_at").eq("user_id", user.id)
    .order("updated_at", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return ok({ conversations: data });
});

export const DELETE = withUser(async ({ supabase, user }) => {
  const { error } = await supabase.from("chat_conversations").delete().eq("user_id", user.id);
  if (error) throw new Error(error.message);
  return ok({ ok: true });
});
