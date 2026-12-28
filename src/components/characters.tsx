"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import { Eye, EyeOff, ExternalLink, Mic, Users } from "lucide-react";
import { api } from "@/lib/client/api";
import type { CharacterEdge, Staff } from "@/lib/anilist";
import { formatBirthday, parseCharacterDescription, ROLE_LABEL } from "@/lib/character-text";
import { useProfile } from "./providers";
import { Cover } from "./anime";
import { cn, ErrorBox, Modal, Section, Spinner } from "./ui";

type Lang = "japanese" | "english";
type Page = { pageInfo: { hasNextPage: boolean; currentPage: number }; edges: CharacterEdge[] };

const ROLE_STYLE: Record<string, string> = {
  MAIN: "bg-accent/15 text-accent",
  SUPPORTING: "bg-sky-500/15 text-sky-400",
  BACKGROUND: "bg-zinc-500/15 text-muted",
};

function RoleBadge({ role }: { role: string }) {
  return <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide", ROLE_STYLE[role])}>{ROLE_LABEL[role] ?? role}</span>;
}

function SpoilerChip({ text, revealAll }: { text: string; revealAll: boolean }) {
  const [open, setOpen] = useState(false);
  const shown = open || revealAll;
  return shown ? (
    <span className="rounded bg-accent/10 px-1 text-fg ring-1 ring-accent/30">
      <ReactMarkdown components={{ p: ({ children }) => <span>{children}</span> }}>{text}</ReactMarkdown>
    </span>
  ) : (
    <button
      onClick={() => setOpen(true)}
      className="mx-0.5 inline-flex items-center gap-1 rounded-md bg-accent/15 px-2 py-0.5 align-baseline text-xs font-semibold text-accent hover:bg-accent/25"
      aria-label="Reveal spoiler"
    >
      <Eye className="h-3 w-3" />Spoiler — tap to reveal
    </button>
  );
}

export function Description({ raw, revealAll }: { raw: string | null; revealAll: boolean }) {
  const { markdown, spoilers } = useMemo(() => parseCharacterDescription(raw), [raw]);
  if (!markdown) return <p className="text-sm text-muted">AniList has no description for this character.</p>;
  return (
    <div className="prose-chat text-sm leading-relaxed">
      <ReactMarkdown
        components={{
          a: ({ href, children }) => {
            const m = href?.match(/^#spoiler-(\d+)$/);
            if (m) return <SpoilerChip text={spoilers[Number(m[1])] ?? ""} revealAll={revealAll} />;
            return <a href={href} target="_blank" rel="noreferrer">{children}</a>;
          },
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}

function VoiceActor({ va, align = "right" }: { va: Staff; align?: "left" | "right" }) {
  return (
    <Link href={`/staff/${va.id}`} className={cn("flex min-w-0 items-center gap-2", align === "right" && "flex-row-reverse text-right")} onClick={(e) => e.stopPropagation()}>
      <Cover src={va.image.large} alt={va.name.full ?? "Voice actor"} className="h-14 w-10 shrink-0 rounded-md" />
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold hover:text-accent">{va.name.full}</p>
        <p className="truncate text-[11px] text-muted">{va.name.native ?? va.languageV2}</p>
      </div>
    </Link>
  );
}

function CharacterModal({ edge, onClose, lang }: { edge: CharacterEdge | null; onClose: () => void; lang: Lang }) {
  const { profile } = useProfile();
  const [revealAll, setRevealAll] = useState(false);
  useEffect(() => setRevealAll(profile?.spoiler_level === "all"), [edge, profile]);
  if (!edge) return null;
  const c = edge.node;
  const vas = [...(lang === "japanese" ? edge.japanese : edge.english), ...(lang === "japanese" ? edge.english : edge.japanese)];
  const facts: [string, string | null][] = [
    ["Role", ROLE_LABEL[edge.role] ?? edge.role],
    ["Gender", c.gender],
    ["Age", c.age],
    ["Birthday", formatBirthday(c.dateOfBirth)],
    ["Blood type", c.bloodType],
  ];
  const hasSpoilers = (c.description ?? "").includes("~!") || c.name.alternativeSpoiler.length > 0;
  return (
    <Modal open onClose={onClose} title={c.name.full ?? "Character"} wide>
      <div className="flex flex-col gap-5 sm:flex-row">
        <div className="w-36 shrink-0 self-center sm:self-start">
          <Cover src={c.image.large} alt={c.name.full ?? ""} className="aspect-[3/4] rounded-xl ring-1 ring-line" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-xl font-bold">{c.name.full}</h3>
          {c.name.native && <p className="text-sm text-muted">{c.name.native}</p>}
          {c.name.alternative.filter(Boolean).length > 0 && <p className="mt-1 text-xs text-muted">Also known as: {c.name.alternative.filter(Boolean).join(", ")}</p>}
          {c.name.alternativeSpoiler.filter(Boolean).length > 0 && (
            <p className="mt-1 text-xs text-muted">
              Hidden names:{" "}
              {c.name.alternativeSpoiler.filter(Boolean).map((n, i) => <SpoilerChip key={i} text={n} revealAll={revealAll} />)}
            </p>
          )}
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
            {facts.filter(([, v]) => v).map(([k, v]) => (
              <div key={k}><dt className="text-xs font-semibold text-muted">{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
        <h4 className="text-sm font-bold">About</h4>
        {hasSpoilers && (
          <button className="chip" onClick={() => setRevealAll((r) => !r)}>
            {revealAll ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            {revealAll ? "Hide spoilers" : "Reveal all spoilers"}
          </button>
        )}
      </div>
      <div className="mt-2"><Description raw={c.description} revealAll={revealAll} /></div>

      <h4 className="mt-5 border-t border-line pt-4 text-sm font-bold">Voice actors</h4>
      {vas.length ? (
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {vas.map((va) => (
            <div key={`${va.id}-${va.languageV2}`} className="rounded-xl border border-line p-2">
              <VoiceActor va={va} align="left" />
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-muted">{va.languageV2}</p>
            </div>
          ))}
        </div>
      ) : <p className="mt-2 text-sm text-muted">No voice actor listed on AniList.</p>}

      <Link href={`/character/${c.id}`} className="btn-outline mr-4 mt-5">Everything they appear in</Link>
      <a href={c.siteUrl} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-1.5 text-sm text-muted hover:text-accent">
        <ExternalLink className="h-4 w-4" />View on AniList
      </a>
    </Modal>
  );
}

export function CharactersSection({ mediaId }: { mediaId: number }) {
  const [edges, setEdges] = useState<CharacterEdge[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<"ALL" | "MAIN" | "SUPPORTING" | "BACKGROUND">("ALL");
  const [lang, setLang] = useState<Lang>("japanese");
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState<CharacterEdge | null>(null);

  const load = async (p: number) => {
    setLoading(true);
    setError(null);
    try {
      const d = await api<Page>(`/api/anilist/media/${mediaId}/characters?page=${p}`);
      setEdges((e) => (p === 1 ? d.edges : [...e, ...d.edges.filter((x) => !e.some((y) => y.node.id === x.node.id))]));
      setHasMore(d.pageInfo.hasNextPage);
      setPage(p);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setEdges([]); setExpanded(false); load(1); }, [mediaId]);

  const filtered = edges.filter((e) => role === "ALL" || e.role === role);
  const shown = expanded ? filtered : filtered.slice(0, 8);
  const hasEnglish = edges.some((e) => e.english.length > 0);

  if (!loading && !error && edges.length === 0) {
    return (
      <Section title="Characters">
        <p className="text-sm text-muted">AniList has no characters listed for this title yet.</p>
      </Section>
    );
  }

  return (
    <Section title="Characters & voice actors">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(["ALL", "MAIN", "SUPPORTING", "BACKGROUND"] as const).map((r) => (
          <button key={r} onClick={() => setRole(r)} className={cn("chip", role === r && "chip-on")}>
            {r === "ALL" ? "All" : ROLE_LABEL[r]}
          </button>
        ))}
        {hasEnglish && (
          <div className="ml-auto flex rounded-xl bg-raised p-0.5 text-xs font-semibold">
            {(["japanese", "english"] as const).map((l) => (
              <button key={l} onClick={() => setLang(l)} className={cn("flex items-center gap-1 rounded-lg px-2.5 py-1", lang === l ? "bg-surface shadow" : "text-muted")}>
                <Mic className="h-3 w-3" />{l === "japanese" ? "Japanese" : "English"}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <ErrorBox message={error} retry={() => load(page)} />}
      {loading && edges.length === 0 && (
        <div className="grid gap-3 sm:grid-cols-2">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-[72px]" />)}</div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {shown.map((e) => {
          const va = (lang === "japanese" ? e.japanese : e.english)[0];
          return (
            <button key={e.node.id} onClick={() => setOpen(e)} className="card flex animate-fade-up items-center justify-between gap-3 overflow-hidden p-0 text-left transition hover:border-accent/60">
              <div className="flex min-w-0 items-center gap-3">
                <Cover src={e.node.image.large} alt={e.node.name.full ?? ""} className="h-[72px] w-[52px] shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{e.node.name.full}</p>
                  <div className="mt-1"><RoleBadge role={e.role} /></div>
                </div>
              </div>
              <div className="min-w-0 max-w-[50%] py-1 pr-2">
                {va ? <VoiceActor va={va} /> : <span className="pr-3 text-[11px] text-muted">No {lang === "japanese" ? "Japanese" : "English"} VA</span>}
              </div>
            </button>
          );
        })}
      </div>

      {!loading && filtered.length === 0 && edges.length > 0 && (
        <p className="text-sm text-muted">No {ROLE_LABEL[role]?.toLowerCase()} characters{hasMore ? " loaded yet" : ""}.</p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {!expanded && filtered.length > 8 && (
          <button className="btn-outline" onClick={() => setExpanded(true)}><Users className="h-4 w-4" />Show all {filtered.length} characters</button>
        )}
        {(expanded || filtered.length <= 8) && hasMore && (
          <button className="btn-outline" onClick={() => { setExpanded(true); load(page + 1); }} disabled={loading}>
            {loading && <Spinner />}Load more characters
          </button>
        )}
      </div>

      <CharacterModal edge={open} onClose={() => setOpen(null)} lang={lang} />
    </Section>
  );
}
