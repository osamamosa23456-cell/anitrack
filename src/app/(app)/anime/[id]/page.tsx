"use client";
import Link from "next/link";
import { use, useState } from "react";
import { Bot, ExternalLink, Eye, EyeOff, Heart, Pencil, PlayCircle, Star } from "lucide-react";
import { useFetch } from "@/lib/client/api";
import type { MediaDetail } from "@/lib/anilist";
import { useProfile, useTracker } from "@/components/providers";
import { AnimeCard, Cover, EntryEditor, FORMAT_LABEL, MEDIA_STATUS_LABEL, ProgressControl, Rail, SEASON_LABEL, StatusMenu, titleOf } from "@/components/anime";
import { cn, ErrorBox, Section, StatusBadge } from "@/components/ui";
import { CharactersSection } from "@/components/characters";
import { MediaExtras } from "@/components/media-extras";

const cleanDesc = (html: string | null) =>
  (html ?? "")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&").replace(/&mdash;/g, "—")
    .replace(/\n{3,}/g, "\n\n").trim();

const fmtDate = (d?: { year: number | null; month: number | null; day: number | null }) =>
  d?.year ? new Date(d.year, (d.month ?? 1) - 1, d.day ?? 1).toLocaleDateString(undefined, { year: "numeric", month: d.month ? "short" : undefined, day: d.day ? "numeric" : undefined }) : null;

const RELATION_LABEL: Record<string, string> = { SEQUEL: "Sequel", PREQUEL: "Prequel", SIDE_STORY: "Side story", SPIN_OFF: "Spin-off", ALTERNATIVE: "Alternative", PARENT: "Parent", SUMMARY: "Summary", OTHER: "Other", CHARACTER: "Character", SOURCE: "Source", ADAPTATION: "Adaptation", COMPILATION: "Compilation", CONTAINS: "Contains" };

export default function AnimePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error, loading, reload } = useFetch<{ media: MediaDetail }>(`/api/anilist/media/${id}`);
  const { byMedia, update } = useTracker();
  const { profile } = useProfile();
  const [editing, setEditing] = useState(false);
  const [showSpoilers, setShowSpoilers] = useState(false);
  const [expanded, setExpanded] = useState(false);

  if (loading) return (
    <div>
      <div className="skeleton -mx-4 mb-6 h-48 rounded-none sm:-mx-6 sm:h-64" />
      <div className="flex gap-6"><div className="skeleton aspect-[3/4] w-40" /><div className="flex-1 space-y-3"><div className="skeleton h-8 w-2/3" /><div className="skeleton h-4 w-1/2" /><div className="skeleton h-24" /></div></div>
    </div>
  );
  if (error || !data) return <ErrorBox message={error ?? "Not found"} retry={reload} />;

  const m = data.media;
  const isManga = m.type === "MANGA";
  const entry = isManga ? undefined : byMedia.get(m.id);
  const title = titleOf(m, profile?.title_language);
  const altTitles = [...new Set([m.title.romaji, m.title.english, m.title.native, ...(m.synonyms ?? [])].filter((t): t is string => Boolean(t) && t !== title))];
  const desc = cleanDesc(m.description);
  const tags = m.tags.filter((t) => showSpoilers || !(t.isMediaSpoiler || t.isGeneralSpoiler));
  const hiddenTags = m.tags.length - m.tags.filter((t) => !(t.isMediaSpoiler || t.isGeneralSpoiler)).length;
  const studios = (m.studios?.nodes ?? []).filter((s) => s.isAnimationStudio).map((s) => s.name);

  const info: [string, React.ReactNode][] = [
    ["Format", m.format ? FORMAT_LABEL[m.format] ?? m.format : null],
    ["Episodes", m.episodes ?? (m.status === "RELEASING" ? "Airing (total TBA)" : null)],
    ["Chapters", m.chapters],
    ["Volumes", m.volumes],
    ["Episode length", m.duration ? `${m.duration} min` : null],
    ["Status", m.status ? (isManga && m.status === "RELEASING" ? "Publishing" : MEDIA_STATUS_LABEL[m.status]) : null],
    ["Next episode", m.nextAiringEpisode ? `Ep ${m.nextAiringEpisode.episode} · ${new Date(m.nextAiringEpisode.airingAt * 1000).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}` : null],
    ["Season", m.season && m.seasonYear ? `${SEASON_LABEL[m.season]} ${m.seasonYear}` : m.seasonYear],
    ["Start date", fmtDate(m.startDate)],
    ["End date", fmtDate(m.endDate)],
    ["Studio", studios.join(", ") || null],
    ["Source", m.source ? m.source.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : null],
    ["Average score", m.averageScore ? `${m.averageScore}%` : null],
    ["Mean score", m.meanScore ? `${m.meanScore}%` : null],
    ["Popularity", m.popularity ? m.popularity.toLocaleString() : null],
  ];

  return (
    <div className="animate-fade-up">
      <div className="relative -mx-4 -mt-6 mb-0 h-44 overflow-hidden sm:-mx-6 sm:h-72" style={{ backgroundColor: m.coverImage.color ?? undefined }}>
        {m.bannerImage && <img src={m.bannerImage} alt="" className="h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/40 to-transparent" />
      </div>

      <div className="relative -mt-20 flex flex-col gap-6 sm:-mt-28 sm:flex-row">
        <div className="w-36 shrink-0 sm:w-52">
          <Cover src={m.coverImage.extraLarge} alt={title} color={m.coverImage.color} className="aspect-[3/4] rounded-2xl shadow-2xl ring-1 ring-line" />
        </div>
        <div className="min-w-0 flex-1 sm:pt-28">
          <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
          {altTitles.length > 0 && <p className="mt-1 line-clamp-2 text-sm text-muted">{altTitles.join(" · ")}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {m.genres.map((g) => <Link key={g} href={`/discover?${isManga ? "type=MANGA&" : ""}genres=${encodeURIComponent(g)}`} className="chip">{g}</Link>)}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {!isManga && <StatusMenu media={m} />}
            {entry && <button className="btn-outline" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" />Edit entry</button>}
            {entry && (
              <button className={cn("btn-outline", entry.favourite && "border-accent text-accent")} onClick={() => update(entry.id, { favourite: !entry.favourite })} aria-pressed={entry.favourite}>
                <Heart className={cn("h-4 w-4", entry.favourite && "fill-accent")} />{entry.favourite ? "Favourited" : "Favourite"}
              </button>
            )}
            <Link href={`/ask?q=${encodeURIComponent(`Tell me about "${title}" (AniList id ${m.id}) — is it a good fit for me? No spoilers.`)}`} className="btn-ghost"><Bot className="h-4 w-4" />Ask AI</Link>
          </div>
          {entry && (
            <div className="card mt-4 flex flex-wrap items-center gap-4 p-4">
              <StatusBadge status={entry.status} />
              {entry.score !== null && <span className="flex items-center gap-1 text-sm font-bold"><Star className="h-4 w-4 fill-warn text-warn" />{entry.score}/10</span>}
              {["NOT_WATCHED", "NOT_INTERESTED", "COMPLETED"].includes(entry.status) ? (entry.status === "COMPLETED" && <span className="text-sm text-muted">{entry.progress}/{entry.media?.episodes ?? "?"} episodes{entry.rewatch_count ? ` · rewatched ${entry.rewatch_count}×` : ""}</span>) : <div className="min-w-[220px] flex-1"><ProgressControl entry={entry} /></div>}
              {entry.notes && <p className="basis-full text-sm text-muted">“{entry.notes}”</p>}
              {entry.import_note && <p className="basis-full text-xs text-violet-400">{entry.import_note}</p>}
            </div>
          )}
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="card h-fit p-4">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm lg:grid-cols-1">
            {info.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => (
              <div key={k}><dt className="text-xs font-semibold text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>
            ))}
          </dl>
          <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4 text-sm">
            {m.trailer?.site === "youtube" && <a className="flex items-center gap-2 hover:text-accent" href={`https://www.youtube.com/watch?v=${m.trailer.id}`} target="_blank" rel="noreferrer"><PlayCircle className="h-4 w-4" />Watch trailer</a>}
            <a className="flex items-center gap-2 hover:text-accent" href={m.siteUrl} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" />View on AniList</a>
          </div>
        </aside>

        <div className="min-w-0">
          <Section title="Synopsis">
            {desc ? (
              <>
                <p className={cn("whitespace-pre-line text-sm leading-relaxed text-fg/90", !expanded && "line-clamp-6")}>{desc}</p>
                {desc.length > 400 && <button onClick={() => setExpanded((e) => !e)} className="mt-2 text-sm font-semibold text-accent">{expanded ? "Show less" : "Read more"}</button>}
              </>
            ) : <p className="text-sm text-muted">No synopsis available.</p>}
          </Section>

          <CharactersSection mediaId={m.id} />

          <MediaExtras mediaId={m.id} />

          {m.tags.length > 0 && (
            <Section title="Tags">
              <div className="flex flex-wrap gap-2">
                {tags.map((t) => (
                  <Link key={t.name} href={`/discover?${isManga ? "type=MANGA&" : ""}tags=${encodeURIComponent(t.name)}`} className={cn("chip", (t.isMediaSpoiler || t.isGeneralSpoiler) && "border-accent/50 text-accent")} title={t.category}>
                    {t.name}<span className="text-muted">{t.rank}%</span>
                  </Link>
                ))}
                {hiddenTags > 0 && (
                  <button className="chip" onClick={() => setShowSpoilers((s) => !s)}>
                    {showSpoilers ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    {showSpoilers ? "Hide spoiler tags" : `Show ${hiddenTags} spoiler tag${hiddenTags > 1 ? "s" : ""}`}
                  </button>
                )}
              </div>
            </Section>
          )}

          {m.relations.edges.length > 0 && (
            <Section title="Related titles">
              <Rail>
                {m.relations.edges.map((e) => (
                  <div key={e.node.id} className="w-32 shrink-0 snap-start sm:w-36">
                    <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-accent">{RELATION_LABEL[e.relationType] ?? e.relationType}</p>
                    <AnimeCard media={e.node} />
                  </div>
                ))}
              </Rail>
            </Section>
          )}

          {m.recommendations.nodes.length > 0 && (
            <Section title="People also recommend">
              <Rail>
                {m.recommendations.nodes.filter((n) => n.mediaRecommendation).map((n) => (
                  <div key={n.mediaRecommendation!.id} className="w-32 shrink-0 snap-start sm:w-36"><AnimeCard media={n.mediaRecommendation!} /></div>
                ))}
              </Rail>
            </Section>
          )}
        </div>
      </div>
      <EntryEditor entry={entry ?? null} open={editing && !!entry} onClose={() => setEditing(false)} />
    </div>
  );
}
