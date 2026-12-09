"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bot, Check, Eraser, KeyRound, Link2, MessageSquarePlus, PanelLeft, Send, Square, Trash2, X } from "lucide-react";
import { api, useFetch } from "@/lib/client/api";
import { BRAND } from "@/lib/brand";
import { useTracker } from "@/components/providers";
import { cn, Spinner } from "@/components/ui";

interface Action { id: string; kind: string; summary: string; state: string; result?: string | null }
interface Msg {
  id: string;
  role: "user" | "assistant";
  content: string;
  meta?: { sources?: { url: string; title: string }[]; actions?: string[]; system?: boolean };
  tools?: string[];
  streaming?: boolean;
  error?: string;
}
interface Conv { id: string; title: string; updated_at: string }

const SUGGESTIONS = [
  "What should I watch next?",
  "Recommend 10 anime similar to Jack-of-All-Trades, Party of None.",
  "Give me anime where the MC starts weak and becomes overpowered.",
  "Is The Faraway Paladin worth watching for me?",
  "Which anime from my list has the best character development?",
  "How many anime have I completed?",
  "When is the next season of That Time I Got Reincarnated as a Slime expected?",
  "Give me an anime with romance, action, and fantasy — but action-led.",
];

function ActionCard({ action, onResolved }: { action: Action; onResolved: (a: Action) => void }) {
  const [busy, setBusy] = useState(false);
  const decide = async (decision: "confirm" | "reject") => {
    setBusy(true);
    try {
      const r = await api<{ state: string; result: string }>(`/api/ai/actions/${action.id}`, { method: "POST", json: { decision } });
      onResolved({ ...action, state: r.state, result: r.result });
    } catch (e) {
      onResolved({ ...action, state: "failed", result: (e as Error).message });
    } finally { setBusy(false); }
  };
  return (
    <div className={cn("mt-3 rounded-xl border p-3 text-sm", action.state === "pending" ? "border-accent/50 bg-accent/5" : "border-line")}>
      <p className="text-xs font-bold uppercase tracking-wider text-muted">Confirm change to your list</p>
      <p className="mt-1">{action.summary}</p>
      {action.state === "pending" ? (
        <div className="mt-3 flex gap-2">
          <button className="btn-primary py-1.5" disabled={busy} onClick={() => decide("confirm")}>{busy ? <Spinner /> : <Check className="h-4 w-4" />}Confirm</button>
          <button className="btn-outline py-1.5" disabled={busy} onClick={() => decide("reject")}><X className="h-4 w-4" />Cancel</button>
        </div>
      ) : (
        <p className={cn("mt-2 text-xs font-semibold", action.state === "confirmed" ? "text-ok" : action.state === "failed" ? "text-accent" : "text-muted")}>
          {action.state === "confirmed" ? `✓ ${action.result ?? "Done"}` : action.state === "rejected" ? "Cancelled" : `Failed: ${action.result}`}
        </p>
      )}
    </div>
  );
}

function Chat() {
  const params = useSearchParams();
  const router = useRouter();
  const { reload: reloadTracker } = useTracker();
  const status = useFetch<{ configured: boolean; model: string | null; webSearch: boolean }>("/api/ai/status");
  const convs = useFetch<{ conversations: Conv[] }>("/api/ai/conversations");
  const [convId, setConvId] = useState<string | null>(params.get("c"));
  const [messages, setMessages] = useState<Msg[]>([]);
  const [actions, setActions] = useState<Record<string, Action>>({});
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [sidebar, setSidebar] = useState(false);
  const [convError, setConvError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const autoSent = useRef(false);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const openConversation = useCallback(async (id: string | null) => {
    abortRef.current?.abort();
    setConvId(id);
    setSidebar(false);
    setConvError(null);
    router.replace(id ? `/ask?c=${id}` : "/ask", { scroll: false });
    if (!id) { setMessages([]); setActions({}); return; }
    setLoadingConv(true);
    try {
      const d = await api<{ messages: Msg[]; actions: Action[] }>(`/api/ai/conversations/${id}`);
      setMessages(d.messages);
      setActions(Object.fromEntries(d.actions.map((a) => [a.id, a])));
    } catch (e) {
      setConvError((e as Error).message);
      setMessages([]);
    } finally { setLoadingConv(false); }
  }, [router]);

  useEffect(() => {
    const c = params.get("c");
    if (c) openConversation(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages]);

  const send = useCallback(async (text: string) => {
    const msg = text.trim();
    if (!msg || busy) return;
    setInput("");
    setBusy(true);
    const assistantId = `a-${Date.now()}`;
    setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "user", content: msg }, { id: assistantId, role: "assistant", content: "", streaming: true, tools: [] }]);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const patch = (fn: (m: Msg) => Msg) => setMessages((list) => list.map((x) => (x.id === assistantId ? fn(x) : x)));
    let newConv: string | null = null;
    try {
      const res = await fetch("/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: convId, message: msg }), signal: ctrl.signal });
      if (!res.ok || !res.body) {
        const e = await res.json().catch(() => ({ error: `Request failed (${res.status})` }));
        throw new Error(e.error);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === "conversation") { newConv = ev.id; if (!convId) { setConvId(ev.id); router.replace(`/ask?c=${ev.id}`, { scroll: false }); } }
          else if (ev.type === "text") patch((m) => ({ ...m, content: m.content + ev.text }));
          else if (ev.type === "tool") patch((m) => ({ ...m, tools: [...(m.tools ?? []), ev.label] }));
          else if (ev.type === "action") {
            setActions((a) => ({ ...a, [ev.action.id]: ev.action }));
            patch((m) => ({ ...m, meta: { ...m.meta, actions: [...(m.meta?.actions ?? []), ev.action.id] } }));
          } else if (ev.type === "tracker_changed") reloadTracker();
          else if (ev.type === "sources") patch((m) => ({ ...m, meta: { ...m.meta, sources: ev.sources } }));
          else if (ev.type === "error") patch((m) => ({ ...m, error: ev.error }));
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") patch((m) => ({ ...m, error: (e as Error).message }));
    } finally {
      patch((m) => ({ ...m, streaming: false }));
      setBusy(false);
      abortRef.current = null;
      if (newConv) convs.reload();
    }
  }, [busy, convId, router, reloadTracker, convs]);

  // Prefilled question from elsewhere in the app (?q=...)
  useEffect(() => {
    const q = params.get("q");
    if (q && status.data?.configured && !autoSent.current) {
      autoSent.current = true;
      router.replace("/ask", { scroll: false });
      send(q);
    }
  }, [params, status.data, send, router]);

  const clearConversation = async () => {
    if (!convId) { setMessages([]); return; }
    await api(`/api/ai/conversations/${convId}?clear=1`, { method: "DELETE" });
    setMessages([]);
    setActions({});
  };
  const deleteConversation = async (id: string) => {
    await api(`/api/ai/conversations/${id}`, { method: "DELETE" });
    if (id === convId) openConversation(null);
    convs.reload();
  };

  if (status.loading) return <div className="grid h-[60vh] place-items-center"><Spinner className="h-6 w-6" /></div>;
  if (!status.data?.configured) {
    return (
      <div className="mx-auto max-w-xl py-16">
        <div className="card p-6">
          <KeyRound className="h-8 w-8 text-accent" />
          <h1 className="mt-3 text-2xl font-bold">Ask AI isn’t set up yet</h1>
          <p className="mt-2 text-sm text-muted">The assistant uses the Anthropic Claude API, and the server doesn’t have an API key. Nothing here is simulated — it stays off until a key is added.</p>
          <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm">
            <li>Create a key at <a className="text-accent underline" href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">console.anthropic.com</a>.</li>
            <li>Add <code className="rounded bg-raised px-1">ANTHROPIC_API_KEY=…</code> to <code className="rounded bg-raised px-1">.env.local</code> or your host’s environment variables.</li>
            <li>Restart or redeploy the app.</li>
          </ol>
        </div>
      </div>
    );
  }

  const conversations = convs.data?.conversations ?? [];
  return (
    <div className="-mx-4 flex h-[calc(100dvh-4rem-4.25rem)] sm:-mx-6 lg:h-[calc(100dvh-4rem)]">
      {/* Sidebar */}
      <aside className={cn(
        "absolute inset-y-0 left-0 z-20 w-72 shrink-0 flex-col border-r border-line bg-surface md:static md:flex md:w-64",
        sidebar ? "fixed top-16 flex" : "hidden",
      )}>
        <div className="flex items-center gap-2 p-3">
          <button className="btn-primary flex-1" onClick={() => openConversation(null)}><MessageSquarePlus className="h-4 w-4" />New chat</button>
          <button className="btn-ghost p-2 md:hidden" onClick={() => setSidebar(false)} aria-label="Close history"><X className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-3">
          <p className="px-2 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-muted">History</p>
          {convs.loading && <div className="p-3"><Spinner /></div>}
          {!convs.loading && conversations.length === 0 && <p className="px-2 text-sm text-muted">No conversations yet.</p>}
          {conversations.map((c) => (
            <div key={c.id} className={cn("group flex items-center rounded-lg", c.id === convId ? "bg-accent/10 text-accent" : "hover:bg-raised")}>
              <button onClick={() => openConversation(c.id)} className="min-w-0 flex-1 truncate px-2 py-2 text-left text-sm">{c.title}</button>
              <button onClick={() => deleteConversation(c.id)} className="p-2 text-muted opacity-0 hover:text-accent group-hover:opacity-100" aria-label={`Delete ${c.title}`}><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
        {conversations.length > 0 && (
          <button className="m-3 mt-0 text-xs text-muted hover:text-accent" onClick={async () => { await api("/api/ai/conversations", { method: "DELETE" }); openConversation(null); convs.reload(); }}>
            Delete all conversations
          </button>
        )}
      </aside>

      {/* Chat */}
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-line px-4 py-2">
          <button className="btn-ghost p-2 md:hidden" onClick={() => setSidebar(true)} aria-label="Open history"><PanelLeft className="h-5 w-5" /></button>
          <Bot className="h-5 w-5 text-accent" />
          <p className="flex-1 truncate text-sm font-semibold">{conversations.find((c) => c.id === convId)?.title ?? BRAND.assistantName}</p>
          {messages.length > 0 && <button className="btn-ghost py-1.5 text-xs" onClick={clearConversation} disabled={busy}><Eraser className="h-4 w-4" />Clear</button>}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-6">
          <div className="mx-auto flex max-w-3xl flex-col gap-5">
            {loadingConv && <div className="py-10 text-center"><Spinner className="mx-auto" /></div>}
            {convError && <p className="text-sm text-accent">{convError}</p>}
            {!loadingConv && messages.length === 0 && (
              <div className="py-6 text-center">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent/15"><Bot className="h-7 w-7 text-accent" /></div>
                <h1 className="mt-4 text-2xl font-bold">Ask me anything about anime</h1>
                <p className="mx-auto mt-2 max-w-md text-sm text-muted">I can see your list, scores, notes and taste profile, recommend titles you haven’t seen, look up release info, and update your tracker for you.</p>
                <div className="mt-6 grid gap-2 text-left sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => send(s)} className="card p-3 text-sm transition hover:border-accent/60 hover:text-accent">{s}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => m.role === "user" ? (
              <div key={m.id} className={cn("flex justify-end", m.meta?.system && "justify-center")}>
                {m.meta?.system
                  ? <p className="rounded-full bg-raised px-3 py-1 text-xs text-muted">{m.content}</p>
                  : <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-sm text-accent-fg">{m.content}</div>}
              </div>
            ) : (
              <div key={m.id} className="flex gap-3">
                <div className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent/15"><Bot className="h-4 w-4 text-accent" /></div>
                <div className="min-w-0 flex-1">
                  {m.streaming && (m.tools?.length ?? 0) > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {[...new Set(m.tools)].map((t, i, arr) => (
                        <span key={t} className="chip py-0.5 text-[11px] text-muted">{i === arr.length - 1 && !m.content ? <Spinner className="h-3 w-3" /> : <Check className="h-3 w-3 text-ok" />}{t}</span>
                      ))}
                    </div>
                  )}
                  {m.content ? (
                    <div className="prose-chat text-sm leading-relaxed">
                      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a> }}>{m.content}</ReactMarkdown>
                    </div>
                  ) : m.streaming && !m.tools?.length ? (
                    <div className="flex gap-1 py-2">{[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 120}ms` }} />)}</div>
                  ) : null}
                  {m.meta?.actions?.map((id) => actions[id] && (
                    <ActionCard key={id} action={actions[id]} onResolved={(a) => { setActions((x) => ({ ...x, [a.id]: a })); if (a.state === "confirmed") reloadTracker(); }} />
                  ))}
                  {m.meta?.sources && m.meta.sources.length > 0 && (
                    <div className="mt-3 border-t border-line pt-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Sources</p>
                      <ul className="mt-1 space-y-0.5">
                        {m.meta.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-xs text-muted hover:text-accent"><Link2 className="h-3 w-3 shrink-0" /><span className="truncate">{s.title}</span></a></li>)}
                      </ul>
                    </div>
                  )}
                  {m.error && <p className="mt-2 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-accent">{m.error}</p>}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
        </div>

        <form
          className="border-t border-line bg-bg/80 px-4 py-3 backdrop-blur"
          onSubmit={(e) => { e.preventDefault(); send(input); }}
        >
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <textarea
              ref={taRef}
              rows={1}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input); }
              }}
              placeholder="Ask about anime, or say “I watched 2 more episodes of…”"
              className="input max-h-44 min-h-[44px] resize-none py-2.5"
              aria-label="Message"
            />
            {busy ? (
              <button type="button" className="btn-outline h-11 w-11 shrink-0 p-0" onClick={() => abortRef.current?.abort()} aria-label="Stop"><Square className="h-4 w-4 fill-current" /></button>
            ) : (
              <button className="btn-primary h-11 w-11 shrink-0 p-0" disabled={!input.trim()} aria-label="Send"><Send className="h-4 w-4" /></button>
            )}
          </div>
          <p className="mx-auto mt-1.5 max-w-3xl text-center text-[11px] text-muted">
            Powered by Claude{status.data.model ? ` (${status.data.model})` : ""}{status.data.webSearch ? " with web search" : ""}. Spoiler settings are in Profile & Settings.
          </p>
        </form>
      </section>
    </div>
  );
}

export default function AskPage() {
  return <Suspense><Chat /></Suspense>;
}
