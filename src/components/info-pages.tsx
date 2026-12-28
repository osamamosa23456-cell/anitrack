"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { api, useFetch } from "@/lib/client/api";
import type { MediaCard } from "@/lib/anilist";
import type { CharacterInfo, PageInfo, StaffInfo, StudioInfo } from "@/lib/anilist-more";
import { formatBirthday } from "@/lib/character-text";
import { AnimeCard, CardGrid, Cover } from "./anime";
import { Description } from "./characters";
import { useProfile } from "./providers";
import { CardGridSkeleton, ErrorBox, PageHeader, Section, Spinner } from "./ui";

const nice = (s: string | null) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : "");
const note = (t: string | null | undefined) => (t ? <p className="mt-1 text-xs text-accent">{t}</p> : null);

/** First page through useFetch, later pages appended. */
function useInfo<T>(kind: string, id: number) {
  const first = useFetch<{ item: T }>(`/api/anilist/info/${kind}/${id}`);
  const [extra, setExtra] = useState<T[]>([]);
  const [busy, setBusy] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  useEffect(() => setExtra([]), [kind, id]);
  const pages = first.data ? [first.data.item, ...extra] : [];
  const more = async () => {
    setBusy(true); setMoreError(null);
    try { const d = await api<{ item: T }>(`/api/anilist/info/${kind}/${id}?page=${pages.length + 1}`); setExtra((x) => [...x, d.item]); }
    catch (e) { setMoreError((e as Error).message); } finally { setBusy(false); }
  };
  return { ...first, pages, more, busy, moreError };
}

function More({ info, busy, more, error }: { info: (PageInfo | undefined)[]; busy: boolean; more: () => void; error: string | null }) {
  return <>{error && <ErrorBox message={error} />}{info.some((i) => i?.hasNextPage) && <div className="mb-10 text-center"><button className="btn-outline" onClick={more} disabled={busy}>{busy && <Spinner />}Load more</button></div>}</>;
}

function Bio({ name, native, image, facts, description, siteUrl }: { name: string | null; native: string | null; image: string | null; facts: [string, React.ReactNode][]; description: string | null; siteUrl: string }) {
  const { profile } = useProfile();
  return (
    <div className="card mb-10 flex flex-col gap-6 p-5 sm:flex-row sm:p-7">
      <Cover src={image} alt={name ?? ""} className="aspect-[3/4] w-40 shrink-0 self-start rounded-xl sm:w-52" />
      <div className="min-w-0 flex-1">
        <h1 className="text-3xl font-bold">{name}</h1>
        {native && <p className="mt-1 text-muted">{native}</p>}
        <dl className="my-5 grid grid-cols-2 gap-x-5 gap-y-3 text-sm md:grid-cols-3">
          {facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-xs font-semibold text-muted">{k}</dt><dd>{v}</dd></div>)}
        </dl>
        <Description raw={description} revealAll={profile?.spoiler_level === "all"} />
        <a href={siteUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-accent"><ExternalLink className="h-4 w-4" />View on AniList</a>
      </div>
    </div>
  );
}
function Person({ href, img, name, sub }: { href: string; img: string | null; name: string | null; sub?: string | null }) {
  return (
    <Link href={href} className="card flex items-center gap-3 overflow-hidden transition hover:border-accent/60">
      <Cover src={img} alt={name ?? ""} className="h-[72px] w-[52px] shrink-0" />
      <span className="min-w-0 pr-3"><span className="block truncate text-sm font-semibold">{name}</span><span className="block truncate text-xs text-muted">{sub}</span></span>
    </Link>
  );
}
const uniq = <T, K>(a: T[], key: (t: T) => K) => [...new Map(a.map((x) => [key(x), x])).values()];
const Loading = () => <><div className="skeleton mb-8 h-64" /><CardGridSkeleton n={6} /></>;

export function CharacterView({ id }: { id: number }) {
  const s = useInfo<CharacterInfo>("character", id);
  if (s.loading) return <Loading />;
  if (s.error || !s.pages[0]) return <ErrorBox message={s.error ?? "Not found"} retry={s.reload} />;
  const c = s.pages[0];
  const edges = uniq(s.pages.flatMap((p) => p.media.edges), (e) => e.node.id);
  const vas = uniq(edges.flatMap((e) => e.voiceActors ?? []), (v) => v.id);
  return (
    <div>
      <Bio name={c.name.full} native={c.name.native} image={c.image.large} description={c.description} siteUrl={c.siteUrl} facts={[["Birthday", formatBirthday(c.dateOfBirth)], ["Age", c.age], ["Gender", c.gender], ["Blood type", c.bloodType], ["Favourites", c.favourites?.toLocaleString()], ["Other names", c.name.alternative.filter(Boolean).join(", ")]]} />
      {vas.length > 0 && <Section title="Voice actors"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{vas.map((v) => <Person key={v.id} href={`/staff/${v.id}`} img={v.image.large} name={v.name.full} sub={v.languageV2} />)}</div></Section>}
      <Section title="Appears in"><CardGrid>{edges.map((e) => <AnimeCard key={e.node.id} media={e.node} footer={note(e.characterRole && `${nice(e.characterRole)} role`)} />)}</CardGrid></Section>
      <More info={[s.pages.at(-1)?.media.pageInfo]} busy={s.busy} more={s.more} error={s.moreError} />
    </div>
  );
}

export function StaffView({ id }: { id: number }) {
  const s = useInfo<StaffInfo>("staff", id);
  if (s.loading) return <Loading />;
  if (s.error || !s.pages[0]) return <ErrorBox message={s.error ?? "Not found"} retry={s.reload} />;
  const c = s.pages[0], last = s.pages.at(-1);
  const roles = s.pages.flatMap((p) => p.characterMedia.edges).flatMap((e) => e.characters.filter((x) => x !== null).map((ch) => ({ ch, media: e.node })));
  const work = s.pages.flatMap((p) => p.staffMedia.edges);
  const title = (m: MediaCard) => m.title.english || m.title.romaji;
  return (
    <div>
      <Bio name={c.name.full} native={c.name.native} image={c.image.large} description={c.description} siteUrl={c.siteUrl} facts={[["Work", c.primaryOccupations?.join(", ")], ["Language", c.languageV2], ["Birthday", formatBirthday(c.dateOfBirth)], ["Age", c.age], ["Gender", c.gender], ["Home town", c.homeTown], ["Years active", c.yearsActive?.join(" to ")], ["Favourites", c.favourites?.toLocaleString()]]} />
      {roles.length > 0 && <Section title="Characters voiced"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{uniq(roles, (r) => r.ch.id).map((r) => <Person key={r.ch.id} href={`/character/${r.ch.id}`} img={r.ch.image.large} name={r.ch.name.full} sub={title(r.media)} />)}</div></Section>}
      {work.length > 0 && <Section title="Production work"><CardGrid>{work.map((e, i) => <AnimeCard key={`${e.node.id}-${i}`} media={e.node} footer={note(e.staffRole)} />)}</CardGrid></Section>}
      <More info={[last?.characterMedia.pageInfo, last?.staffMedia.pageInfo]} busy={s.busy} more={s.more} error={s.moreError} />
    </div>
  );
}

export function StudioView({ id }: { id: number }) {
  const s = useInfo<StudioInfo>("studio", id);
  if (s.loading) return <Loading />;
  if (s.error || !s.pages[0]) return <ErrorBox message={s.error ?? "Not found"} retry={s.reload} />;
  const c = s.pages[0];
  return (
    <div>
      <PageHeader title={c.name} subtitle={`${(c.favourites ?? 0).toLocaleString()} favourites. Newest work first.`} actions={<a href={c.siteUrl} target="_blank" rel="noreferrer" className="btn-outline"><ExternalLink className="h-4 w-4" />View on AniList</a>} />
      <div className="mb-8"><CardGrid>{uniq(s.pages.flatMap((p) => p.media.nodes), (m) => m.id).map((m) => <AnimeCard key={m.id} media={m} />)}</CardGrid></div>
      <More info={[s.pages.at(-1)?.media.pageInfo]} busy={s.busy} more={s.more} error={s.moreError} />
    </div>
  );
}
