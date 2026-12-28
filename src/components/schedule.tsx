"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useFetch } from "@/lib/client/api";
import type { Airing } from "@/lib/anilist-more";
import { Cover, titleOf } from "./anime";
import { useProfile, useTracker } from "./providers";
import { cn, ErrorBox, PageHeader, Section, StatusBadge } from "./ui";

/** Local-midnight bounds for a day; null until mounted so the server's clock is never used. */
function useDay(offset: number) {
  const [path, setPath] = useState<string | null>(null);
  useEffect(() => {
    const a = new Date(); a.setHours(0, 0, 0, 0); a.setDate(a.getDate() + offset);
    const b = new Date(a); b.setDate(b.getDate() + 1);
    setPath(`/api/anilist/schedule?from=${a.getTime() / 1000}&to=${b.getTime() / 1000}`);
  }, [offset]);
  return useFetch<{ airing: Airing[] }>(path);
}

function Row({ a }: { a: Airing }) {
  const { byMedia } = useTracker();
  const { profile } = useProfile();
  const entry = byMedia.get(a.media.id);
  const past = a.airingAt * 1000 < Date.now();
  const title = titleOf(a.media, profile?.title_language);
  return (
    <Link href={`/anime/${a.media.id}`} className={cn("card flex items-center gap-4 overflow-hidden pr-4 transition hover:border-accent/60", entry && "border-accent/70")}>
      <Cover src={a.media.coverImage.large} alt={title} className="h-24 w-[68px] shrink-0" />
      <span className="min-w-0 flex-1">
        <span className={cn("font-display text-xl font-bold", past ? "text-muted" : "text-accent")}>{new Date(a.airingAt * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
        <span className="line-clamp-2 text-sm font-semibold">{title}</span>
        <span className="text-xs text-muted">Episode {a.episode}{past ? ", aired" : ""}</span>
      </span>
      {entry && <StatusBadge status={entry.status} />}
    </Link>
  );
}
const Skeletons = () => <div className="grid gap-3 md:grid-cols-2">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-24" />)}</div>;

export function ScheduleView() {
  const [day, setDay] = useState(0);
  const [mine, setMine] = useState(false);
  const { byMedia } = useTracker();
  const { data, error, loading, reload } = useDay(day);
  const [labels, setLabels] = useState<string[]>([]);
  useEffect(() => setLabels(Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return i ? d.toLocaleDateString(undefined, { weekday: "long" }) : "Today"; })), []);
  const rows = (data?.airing ?? []).filter((a) => !mine || byMedia.has(a.media.id));
  return (
    <div>
      <PageHeader title="Airing schedule" subtitle="Episode times are shown in your local time." />
      <div className="mb-6 flex flex-wrap gap-2">
        {labels.map((l, i) => <button key={l} className={cn("chip py-2", day === i && "chip-on")} aria-pressed={day === i} onClick={() => setDay(i)}>{l}</button>)}
        <button className={cn("chip py-2", mine && "chip-on")} aria-pressed={mine} onClick={() => setMine((m) => !m)}>Only my anime</button>
      </div>
      {error ? <ErrorBox message={error} retry={reload} /> : loading || !data ? <Skeletons /> : rows.length ? <div className="grid gap-3 md:grid-cols-2">{rows.map((a) => <Row key={a.id} a={a} />)}</div> : <p className="text-muted">{mine ? "Nothing on your list airs this day." : "Nothing is listed for this day."}</p>}
    </div>
  );
}

/** Home page: the next few episodes still to air today, your own shows first. */
export function NextUp() {
  const { byMedia } = useTracker();
  const { data, error, reload } = useDay(0);
  const rows = (data?.airing ?? []).filter((a) => a.airingAt * 1000 > Date.now()).sort((a, b) => Number(byMedia.has(b.media.id)) - Number(byMedia.has(a.media.id)) || a.airingAt - b.airingAt).slice(0, 4);
  return (
    <Section title="Still to air today" href="/schedule" linkLabel="Full schedule">
      {error ? <ErrorBox message={error} retry={reload} /> : !data ? <Skeletons /> : rows.length ? <div className="grid gap-3 md:grid-cols-2">{rows.map((a) => <Row key={a.id} a={a} />)}</div> : <p className="text-sm text-muted">Everything for today has aired.</p>}
    </Section>
  );
}
