"use client";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { useFetch } from "@/lib/client/api";
import type { MediaExtra } from "@/lib/anilist-more";
import { Cover } from "./anime";
import { ErrorBox, Section } from "./ui";

const nice = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");
const safe = (u: string | null): u is string => /^https?:\/\//.test(u ?? "");

export function Bars({ rows }: { rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div className="space-y-2">
      {rows.map(([label, n]) => (
        <div key={label} className="grid grid-cols-[5.5rem_1fr_4.5rem] items-center gap-3 text-sm">
          <span>{label}</span>
          <span className="h-3 rounded-full bg-accent" style={{ width: `${Math.max(1, (n / max) * 100)}%` }} />
          <span className="text-right text-muted">{n.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}

/** Staff, community stats, rankings, links and reviews for one title. */
export function MediaExtras({ mediaId }: { mediaId: number }) {
  const { data, error, loading, reload } = useFetch<{ extra: MediaExtra }>(`/api/anilist/media/${mediaId}/extras`);
  if (loading) return <div className="skeleton mb-10 h-48" />;
  if (error || !data) return <div className="mb-10"><ErrorBox message={error ?? "No data"} retry={reload} /></div>;
  const x = data.extra;
  const links = x.externalLinks.filter((l) => safe(l.url));
  const episodes = x.streamingEpisodes.filter((e) => safe(e.url));
  return (
    <>
      {x.studios.edges.length > 0 && (
        <Section title="Studios and producers">
          <div className="flex flex-wrap gap-2">
            {x.studios.edges.map((s) => <Link key={s.node.id} href={`/studio/${s.node.id}`} className="chip">{s.node.name}{s.isMain && <span className="text-accent">Main</span>}</Link>)}
          </div>
        </Section>
      )}
      {x.staff.edges.length > 0 && (
        <Section title="Staff">
          <div className="grid gap-3 sm:grid-cols-2">
            {x.staff.edges.map((s, i) => (
              <Link key={`${s.node.id}-${i}`} href={`/staff/${s.node.id}`} className="card flex items-center gap-3 overflow-hidden transition hover:border-accent/60">
                <Cover src={s.node.image.large} alt={s.node.name.full ?? ""} className="h-[72px] w-[52px] shrink-0" />
                <span className="min-w-0 pr-3"><span className="block truncate text-sm font-semibold">{s.node.name.full}</span><span className="line-clamp-2 text-xs text-muted">{s.role}</span></span>
              </Link>
            ))}
          </div>
        </Section>
      )}
      <Section title="Community stats">
        {x.rankings.length > 0 && (
          <div className="mb-5 flex flex-wrap gap-2">
            {x.rankings.map((r) => <span key={r.id} className="chip"><b className="text-accent">#{r.rank}</b>{r.context}{r.allTime ? "" : r.year ? ` ${r.year}` : ""}</span>)}
          </div>
        )}
        <div className="grid gap-8 xl:grid-cols-2">
          {!!x.stats.scoreDistribution?.length && <div><h3 className="mb-3 text-sm font-bold">Scores given</h3><Bars rows={x.stats.scoreDistribution.map((s) => [`${s.score}%`, s.amount])} /></div>}
          {!!x.stats.statusDistribution?.length && <div><h3 className="mb-3 text-sm font-bold">On people’s lists</h3><Bars rows={x.stats.statusDistribution.map((s) => [nice(s.status), s.amount])} /></div>}
        </div>
        <p className="mt-4 text-sm text-muted">{(x.favourites ?? 0).toLocaleString()} people have this as a favourite.{x.hashtag ? ` Hashtag: ${x.hashtag}` : ""}</p>
      </Section>
      {(links.length > 0 || episodes.length > 0) && (
        <Section title="Where to watch, read and follow">
          <div className="flex flex-wrap gap-2">
            {links.map((l) => <a key={l.id} href={l.url!} target="_blank" rel="noreferrer" className="chip">{l.site}{l.language && <span className="text-muted">{l.language}</span>}<ExternalLink className="h-3 w-3" /></a>)}
          </div>
          {episodes.length > 0 && (
            <details className="mt-4"><summary className="cursor-pointer text-sm font-semibold text-accent">Show {episodes.length} episode links</summary>
              <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">{episodes.map((e, i) => <li key={i}><a className="hover:text-accent" href={e.url!} target="_blank" rel="noreferrer">{e.title} <span className="text-muted">({e.site})</span></a></li>)}</ul>
            </details>
          )}
        </Section>
      )}
      {x.reviews.nodes.length > 0 && (
        <Section title="Reviews">
          <div className="grid gap-3 sm:grid-cols-2">
            {x.reviews.nodes.map((r) => (
              <a key={r.id} href={r.siteUrl} target="_blank" rel="noreferrer" className="card block p-4 transition hover:border-accent/60">
                <p className="text-sm"><b className="text-accent">{r.score}/100</b> by {r.user?.name ?? "someone"}</p>
                <p className="mt-2 text-sm">{r.summary}</p>
                <p className="mt-2 text-xs text-muted">{r.rating} of {r.ratingAmount} readers liked it. Read it on AniList.</p>
              </a>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}
