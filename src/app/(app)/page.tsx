"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Bot, Sparkles } from "lucide-react";
import { useFetch } from "@/lib/client/api";
import { computeStats, formatMinutes } from "@/lib/stats";
import type { MediaCard } from "@/lib/anilist";
import type { TasteMatch } from "@/lib/recommend";
import type { EntryWithMedia } from "@/lib/types";
import { useProfile, useTracker } from "@/components/providers";
import { AnimeCard, Cover, EntryEditor, ProgressControl, Rail } from "@/components/anime";
import { NextUp } from "@/components/schedule";
import { EmptyState, ErrorBox, Section, StatusBadge } from "@/components/ui";

function RailSkeleton() {
  return (
    <Rail>
      {Array.from({ length: 7 }).map((_, i) => (
        <div key={i} className="w-36 shrink-0 sm:w-40"><div className="skeleton aspect-[3/4]" /><div className="skeleton mt-2 h-4" /></div>
      ))}
    </Rail>
  );
}

function MediaRail({ path, empty }: { path: string; empty: string }) {
  const { data, error, loading, reload } = useFetch<{ media: MediaCard[] }>(path);
  if (loading) return <RailSkeleton />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data?.media.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <Rail>
      {data.media.map((m) => <div key={m.id} className="w-36 shrink-0 snap-start sm:w-40"><AnimeCard media={m} /></div>)}
    </Rail>
  );
}

function EntryTile({ e, onEdit }: { e: EntryWithMedia; onEdit: () => void }) {
  return (
    <div className="card flex gap-3 p-3">
      <Link href={e.anilist_id ? `/anime/${e.anilist_id}` : "#"} className="shrink-0">
        <Cover src={e.media?.cover} alt={e.title} className="h-24 w-[68px] rounded-lg" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <button onClick={onEdit} className="line-clamp-2 text-left text-sm font-semibold hover:text-accent">{e.media?.title ?? e.title}</button>
        <ProgressControl entry={e} size="sm" />
      </div>
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const { entries, loading } = useTracker();
  const { profile, email } = useProfile();
  const [editing, setEditing] = useState<EntryWithMedia | null>(null);
  const [ask, setAsk] = useState("");
  const stats = useMemo(() => computeStats(entries, []), [entries]);
  const recs = useFetch<{ matches: TasteMatch[] }>(entries.length && !entries.some((e) => e.match_state === "pending") ? "/api/recommendations" : null, [entries.length]);

  const watching = entries.filter((e) => e.status === "WATCHING");
  const attention = entries.filter((e) => e.status === "NEEDS_CONFIRMATION" || e.status === "NEEDS_REVIEW" || e.match_state === "uncertain" || e.match_state === "not_found");
  const recentlyCompleted = entries
    .filter((e) => e.status === "COMPLETED")
    .sort((a, b) => (b.completed_at ?? b.updated_at).localeCompare(a.completed_at ?? a.updated_at))
    .slice(0, 12);
  const recentlyAdded = [...entries].filter((e) => !["NOT_WATCHED", "NOT_INTERESTED"].includes(e.status)).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 12);
  const name = profile?.display_name || email?.split("@")[0] || "there";
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div>
      {/* Hero */}
      <section className="relative mb-10 overflow-hidden rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <div className="planet -right-24 -top-40 h-80 w-80 opacity-50" />
        <div className="relative grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-end">
          <div>
            <p className="text-sm font-semibold text-accent">{greet}</p>
            <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Welcome back, {name}</h1>
            <p className="mt-2 text-muted">
              {watching.length ? `You're watching ${watching.length} ${watching.length === 1 ? "show" : "shows"}.` : "Nothing in progress — find your next watch below."}
            </p>
            <form
              className="mt-5 flex gap-2"
              onSubmit={(e) => { e.preventDefault(); router.push(ask.trim() ? `/ask?q=${encodeURIComponent(ask.trim())}` : "/ask"); }}
            >
              <div className="relative flex-1">
                <Bot className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-accent" />
                <input className="input pl-9" placeholder="Ask AI: what should I watch next?" value={ask} onChange={(e) => setAsk(e.target.value)} />
              </div>
              <button className="btn-primary">Ask<ArrowRight className="h-4 w-4" /></button>
            </form>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              ["Completed", stats.totals.completed],
              ["Episodes", stats.totals.episodes.toLocaleString()],
              ["Watch time", formatMinutes(stats.totals.minutes)],
              ["Mean score", stats.totals.meanScore ?? "—"],
            ].map(([k, v]) => (
              <Link href="/stats" key={k as string} className="rounded-xl border border-line bg-raised/50 p-3 transition hover:border-accent/50">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{k}</p>
                <p className="font-display text-xl font-bold">{loading ? "…" : v}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {attention.length > 0 && (
        <Section title="Needs your attention">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {attention.map((e) => (
              <button key={e.id} onClick={() => setEditing(e)} className="card flex items-center gap-3 p-3 text-left transition hover:border-violet-500/60">
                <Cover src={e.media?.cover} alt={e.title} className="h-16 w-12 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{e.media?.title ?? e.title}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                    <AlertCircle className="h-3 w-3 text-violet-400" />
                    {e.status === "NEEDS_CONFIRMATION" ? `Confirm status · last at ep ${e.progress}` : e.match_state === "uncertain" ? "Check the AniList match" : e.match_state === "not_found" ? "Not found on AniList — pick a match" : "Review needed"}
                  </p>
                </div>
                <StatusBadge status={e.status} />
              </button>
            ))}
          </div>
        </Section>
      )}

      <Section title="Currently watching" href="/my-anime?status=WATCHING">
        {loading ? <RailSkeleton /> : watching.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {watching.slice(0, 9).map((e) => <EntryTile key={e.id} e={e} onEdit={() => setEditing(e)} />)}
          </div>
        ) : (
          <EmptyState title="You're not watching anything right now" body="Start something from your recommendations or Discover." action={<Link href="/recommendations" className="btn-primary"><Sparkles className="h-4 w-4" />Get recommendations</Link>} />
        )}
      </Section>

      <NextUp />

      <Section title="Recommended for you" href="/recommendations">
        {recs.loading || (!recs.data && !recs.error) ? <RailSkeleton /> : recs.error ? <ErrorBox message={recs.error} retry={recs.reload} /> : (
          <Rail>
            {recs.data!.matches.slice(0, 10).map((m) => (
              <div key={m.media.id} className="w-36 shrink-0 snap-start sm:w-40">
                <AnimeCard media={m.media} footer={<p className="mt-1 text-xs font-semibold text-accent">{m.match}% taste match</p>} />
              </div>
            ))}
          </Rail>
        )}
      </Section>

      {recentlyCompleted.length > 0 && (
        <Section title="Recently completed" href="/my-anime?status=COMPLETED">
          <Rail>
            {recentlyCompleted.map((e) => (
              <Link key={e.id} href={e.anilist_id ? `/anime/${e.anilist_id}` : "/my-anime"} className="group w-32 shrink-0 snap-start">
                <Cover src={e.media?.cover} alt={e.title} className="aspect-[3/4] rounded-xl ring-1 ring-line transition group-hover:-translate-y-1" />
                <p className="mt-2 line-clamp-2 text-xs font-semibold group-hover:text-accent">{e.media?.title ?? e.title}</p>
                {e.score !== null && <p className="text-xs text-muted">★ {e.score}/10</p>}
              </Link>
            ))}
          </Rail>
        </Section>
      )}

      <Section title="Trending now" href="/discover?sort=TRENDING_DESC">
        <MediaRail path="/api/anilist/browse?sort=TRENDING_DESC&perPage=14" empty="No trending data available right now." />
      </Section>

      <Section title="Upcoming" href="/discover?status=NOT_YET_RELEASED">
        <MediaRail path="/api/anilist/browse?sort=POPULARITY_DESC&status=NOT_YET_RELEASED&perPage=14" empty="No upcoming titles available right now." />
      </Section>

      {recentlyAdded.length > 0 && (
        <Section title="Recently added to your list" href="/my-anime">
          <Rail>
            {recentlyAdded.map((e) => (
              <button key={e.id} onClick={() => setEditing(e)} className="group w-32 shrink-0 snap-start text-left">
                <Cover src={e.media?.cover} alt={e.title} className="aspect-[3/4] rounded-xl ring-1 ring-line transition group-hover:-translate-y-1" />
                <p className="mt-2 line-clamp-2 text-xs font-semibold group-hover:text-accent">{e.media?.title ?? e.title}</p>
                <StatusBadge status={e.status} className="mt-1 inline-block" />
              </button>
            ))}
          </Rail>
        </Section>
      )}

      <EntryEditor entry={editing ? entries.find((x) => x.id === editing.id) ?? editing : null} open={!!editing} onClose={() => setEditing(null)} />
    </div>
  );
}
