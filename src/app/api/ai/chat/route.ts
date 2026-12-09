import type Anthropic from "@anthropic-ai/sdk";
import { fail } from "@/lib/api";
import { getCtx } from "@/lib/supabase/server";
import { aiConfigured, aiModel, anthropic, webSearchEnabled } from "@/lib/ai/client";
import { buildSystemPrompt } from "@/lib/ai/system-prompt";
import { runTool, TOOL_DEFS, type ToolCtx } from "@/lib/ai/tools";
import { listEntries } from "@/lib/tracker";
import { loadProfile } from "@/lib/profile";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

const TOOL_LABEL: Record<string, string> = {
  get_my_list: "Checking your list",
  get_my_stats: "Calculating your stats",
  search_anime: "Searching AniList",
  get_anime_details: "Reading anime details",
  get_taste_matches: "Finding taste matches",
  update_list_entry: "Updating your list",
  add_to_list: "Adding to your list",
  remove_from_list: "Preparing removal",
  web_search: "Searching the web",
};

export async function POST(req: Request) {
  if (!aiConfigured()) {
    return fail("Ask AI is not set up: add ANTHROPIC_API_KEY to the server environment and restart.", 503);
  }
  const ctx = await getCtx();
  if (!ctx) return fail("You are signed out.", 401);
  const { supabase: db, user } = ctx;

  const body = await req.json().catch(() => ({}));
  const text = String(body.message ?? "").trim();
  if (!text) return fail("Message is empty");
  if (text.length > 8000) return fail("Message is too long");

  // Conversation
  let conversationId: string = body.conversationId;
  if (conversationId) {
    const { data } = await db.from("chat_conversations").select("id").eq("id", conversationId).eq("user_id", user.id).maybeSingle();
    if (!data) return fail("Conversation not found", 404);
  } else {
    const title = text.length > 60 ? `${text.slice(0, 57)}…` : text;
    const { data, error } = await db.from("chat_conversations").insert({ user_id: user.id, title }).select("id").single();
    if (error) return fail(error.message, 500);
    conversationId = data.id;
  }

  const { data: history } = await db
    .from("chat_messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(24);
  await db.from("chat_messages").insert({ conversation_id: conversationId, user_id: user.id, role: "user", content: text });

  const [profile, entries] = await Promise.all([loadProfile(db, user.id), listEntries(db, user.id)]);
  const web = webSearchEnabled();
  const system = buildSystemPrompt(profile, entries, web);

  // Replay history as plain text, merging consecutive same-role turns.
  const messages: Anthropic.MessageParam[] = [];
  for (const m of [...(history ?? [])].reverse()) {
    const last = messages[messages.length - 1];
    if (last && last.role === m.role) last.content = `${last.content}\n\n${m.content}`;
    else messages.push({ role: m.role as "user" | "assistant", content: m.content });
  }
  while (messages.length && messages[0].role !== "user") messages.shift();
  const last = messages[messages.length - 1];
  if (last && last.role === "user") last.content = `${last.content}\n\n${text}`;
  else messages.push({ role: "user", content: text });

  const tools: Anthropic.Messages.ToolUnion[] = [...TOOL_DEFS];
  if (web) tools.push({ type: "web_search_20250305", name: "web_search", max_uses: 4 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (ev: Record<string, unknown>) => controller.enqueue(encoder.encode(JSON.stringify(ev) + "\n"));
      send({ type: "conversation", id: conversationId });

      let fullText = "";
      const sources = new Map<string, string>();
      const toolsUsed: string[] = [];
      const actionIds: string[] = [];
      const toolCtx: ToolCtx = {
        db, userId: user.id, conversationId, profile,
        emit: (ev) => {
          if (ev.type === "action") actionIds.push((ev.action as { id: string }).id);
          send(ev);
        },
      };

      try {
        let afterTool = false;
        for (let turn = 0; turn < 10; turn++) {
          if (afterTool && fullText && !fullText.endsWith("\n")) {
            fullText += "\n\n";
            send({ type: "text", text: "\n\n" });
          }
          const s = anthropic().messages.stream({ model: aiModel(), max_tokens: 4096, system, tools, messages }, { signal: req.signal });
          s.on("text", (t) => {
            fullText += t;
            send({ type: "text", text: t });
          });
          s.on("streamEvent", (ev) => {
            if (ev.type === "content_block_start" && (ev.content_block.type === "tool_use" || ev.content_block.type === "server_tool_use")) {
              const name = ev.content_block.name;
              toolsUsed.push(name);
              send({ type: "tool", name, label: TOOL_LABEL[name] ?? name });
            }
          });
          const final = await s.finalMessage();

          for (const block of final.content) {
            if (block.type === "text" && block.citations) {
              for (const c of block.citations) {
                if (c.type === "web_search_result_location" && c.url) sources.set(c.url, c.title ?? c.url);
              }
            }
          }
          messages.push({ role: "assistant", content: final.content });

          if (final.stop_reason === "tool_use") {
            const results: Anthropic.ToolResultBlockParam[] = [];
            for (const block of final.content) {
              if (block.type !== "tool_use") continue;
              let out: unknown;
              let isError = false;
              try {
                out = await runTool(block.name, (block.input ?? {}) as Record<string, unknown>, toolCtx);
              } catch (e) {
                out = { error: (e as Error).message };
                isError = true;
              }
              results.push({ type: "tool_result", tool_use_id: block.id, content: JSON.stringify(out).slice(0, 24000), is_error: isError });
            }
            messages.push({ role: "user", content: results });
            afterTool = true;
            continue;
          }
          afterTool = false;
          if (final.stop_reason === "pause_turn") continue;
          break;
        }

        const srcList = [...sources.entries()].map(([url, title]) => ({ url, title }));
        if (srcList.length) send({ type: "sources", sources: srcList });
        const { data: saved } = await db
          .from("chat_messages")
          .insert({ conversation_id: conversationId, user_id: user.id, role: "assistant", content: fullText.trim() || "(no reply)", meta: { sources: srcList, tools: toolsUsed, actions: actionIds } })
          .select("id")
          .single();
        await db.from("chat_conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);
        send({ type: "done", messageId: saved?.id });
      } catch (e) {
        const msg = (e as { status?: number; message?: string }).status === 401
          ? "The Anthropic API key was rejected. Check ANTHROPIC_API_KEY."
          : (e as Error).message || "The AI request failed.";
        if (fullText.trim()) {
          await db.from("chat_messages").insert({ conversation_id: conversationId, user_id: user.id, role: "assistant", content: `${fullText.trim()}\n\n_(Response interrupted: ${msg})_` });
        }
        send({ type: "error", error: msg });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" },
  });
}
