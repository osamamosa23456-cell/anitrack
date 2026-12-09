"use client";
import Link from "next/link";
import { useState } from "react";
import { Bot, Info, RefreshCw, Sparkles } from "lucide-react";
import { useFetch } from "@/lib/client/api";
import type { TasteMatch } from "@/lib/recommend";
import { useTracker } from "@/components/providers";
import { Cover, FORMAT_LABEL, MEDIA_STATUS_LABEL, StatusMenu, titleOf } from "@/components/anime";
import { cn, EmptyState, ErrorBox, PageHeader, Section } from "@/components/ui";

const AI_PROMPT =
  "Recommend 10 anime for me that I haven't watched, based on my list and taste profile. For each one: why it fits me, whether the MC starts weak or strong and how powerful they become, how much action vs romance, the world-building, seasons/episodes, and whether it's finished or ongoing. No spoilers.";

function MatchCard({ m }: { m: TasteMatch }) {
  const media = m.media;
  const title = titleOf(media);
  return (
    <div className="card flex animate-fade-up gap-4 p-4">
      <Link href={`/anime/${media.id}`} className="shrink-0">
        <Cover src={media.coverImage.large} alt={title} color={media.coverImage.color} className="h-36 w-24 rounded-xl" />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/anime/${media.id}`} className="line-clamp-2 font-semibold hover:text-accent">{title}</Link>
          <span className="shrink-0 rounded-lg bg-accent/15 px-2 py-0.5 font-display text-sm font-bold text-accent">{m.match}%</span>
        </div>
        <p className="mt-0.5 text-xs text-muted">
          {[media.format && FORMAT_LABEL[media.format], media.seasonYear, media.episodes ? `${media.episodes} eps` : null, media.status && MEDIA_STATUS_LABEL[media.status], media.averageScore ? `${media.averageScore}% avg` : null].filter(Boolean).join(" · ")}
        </p>
        <ul className="mt-2 space-y-0.5 text-xs">
          {m.reasons.slice(0, 3).map((r) => <li key={r} className="flex gap-1.5"><span className="text-ok">✓</span>{r}</li>)}
          {m.cautions.slice(0, 2).map((c) => <li key={c} className="flex gap-1.5 text-muted"><span className="text-warn">!</span>{c}</li>)}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <StatusMenu media={media} />
          <Link href={`/ask?q=${encodeURIComponent(`Is "${title}" (AniList id ${media.id}) a good fit for me? Cover MC power progression, action vs romance, world-building, and seasons. No spoilers.`)}`} className="btn-ghost text-xs"><Bot className="h-4 w-4" />Ask AI why</Link>
        </div>
      </div>
    </div>
  );
}

export default function RecommendationsPage() {
  const { entries, byMedia, loading: trackerLoading } = useTracker();
  const [nonce, setNonce] = useState(0);
  const pending = entries.some((e) => e.match_state === "pending");
  const { data, error, loading, reload } = useFetch<{ matches: TasteMatch[]; continuations: TasteMatch[]; basis: string[] }>(
    !trackerLoading && !pending ? `/api/recommendations?n=${nonce}` : null,
  );
  // Hide anything added to the list since loading.
  const matches = data?.matches.filter((m) => !byMedia.has(m.media.id)) ?? [];
  const continuations = data?.continuations.filter((m) => !byMedia.has(m.media.id)) ?? [];

  return (
    <div>
      <PageHeader
        title="Recommended for you"
        subtitle="Scored against your own list — never includes anything you've watched, planned or excluded."
        actions={
          <>
            <button className="btn-outline" onClick={() => { setNonce((n) => n + 1); }} disabled={loading}><RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />Refresh</button>
            <Link href={`/ask?q=${encodeURIComponent(AI_PROMPT)}`} className="btn-primary"><Sparkles className="h-4 w-4" />Get AI picks</Link>
          </>
        }
      />
      <div className="card mb-6 flex gap-3 p-4 text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <p className="text-muted">
          <span className="font-semibold text-fg">Taste matches</span> are calculated from the tags and genres of your reference titles
          {data?.basis.length ? <> ({data.basis.join(", ")})</> : null}, your high scores, and AniList community recommendations.
          For a detailed breakdown of MC power progression, romance level and world-building, use <span className="font-semibold text-fg">Get AI picks</span>.
        </p>
      </div>

      {pending && <EmptyState title="Still matching your imported titles" body="Recommendations appear once your history is matched to AniList." />}
      {error && <ErrorBox message={error} retry={reload} />}
      {loading && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-44" />)}</div>
      )}
      {!loading && data && (
        <>
          {matches.length === 0 ? (
            <EmptyState title="No new matches right now" body="Try refreshing later, or ask the AI for ideas." />
          ) : (
            <div className="mb-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{matches.map((m) => <MatchCard key={m.media.id} m={m} />)}</div>
          )}
          {continuations.length > 0 && (
            <Section title="Continue franchises you've watched">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{continuations.map((m) => <MatchCard key={m.media.id} m={m} />)}</div>
            </Section>
          )}
        </>
      )}
    </div>
  );
}
