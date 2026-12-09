"use client";
import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFetch } from "@/lib/client/api";
import { formatMinutes, type Stats } from "@/lib/stats";
import { useTracker } from "@/components/providers";
import { Cover } from "@/components/anime";
import { EmptyState, ErrorBox, PageHeader, Stat } from "@/components/ui";

const ACCENT = "#ef3b45";
const AXIS = "#8f8790";
const STATUS_COLORS: Record<string, string> = { Completed: "#34c780", Watching: ACCENT, Planning: "#38bdf8", "On Hold": "#f0b43c", Dropped: "#71717a", "Needs Confirmation": "#8b5cf6" };
const tooltip = {
  contentStyle: { background: "rgb(var(--surface))", border: "1px solid rgb(var(--line))", borderRadius: 12, fontSize: 12, color: "rgb(var(--fg))" },
  cursor: { fill: "rgba(239,59,69,.08)" },
};

function ChartCard({ title, children, note, className }: { title: string; children: React.ReactNode; note?: string; className?: string }) {
  return (
    <div className={`card p-4 ${className ?? ""}`}>
      <h3 className="mb-3 text-sm font-bold">{title}</h3>
      {children}
      {note && <p className="mt-2 text-xs text-muted">{note}</p>}
    </div>
  );
}

export default function StatsPage() {
  const { version } = useTracker();
  const { data: s, error, loading, reload } = useFetch<Stats>("/api/stats", [version]);

  if (loading && !s) return (
    <div>
      <PageHeader title="Statistics" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-24" />)}</div>
    </div>
  );
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!s) return null;
  const t = s.totals;
  if (t.completed + t.watching + t.paused + t.dropped + t.needsConfirmation === 0) {
    return <div><PageHeader title="Statistics" /><EmptyState icon={<BarChart3 className="h-8 w-8" />} title="No watch history yet" body="Statistics appear as you track anime." /></div>;
  }
  const monthLabel = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString(undefined, { month: "short" });
  const anyActivity = s.monthlyActivity.some((m) => m.events > 0);

  return (
    <div>
      <PageHeader title="Statistics" subtitle="Calculated live from your saved tracker data." />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Completed" value={t.completed} sub={`${t.watching} watching · ${t.planning} planned`} />
        <Stat label="Episodes watched" value={t.episodes.toLocaleString()} sub="Includes rewatches" />
        <Stat label="Watch time" value={formatMinutes(t.minutes)} sub={t.minutesKnown ? "Estimated from episode lengths" : "Estimate — some episode lengths unknown"} />
        <Stat label="Mean score" value={t.meanScore ?? "—"} sub={t.scored ? `${t.scored} rated title${t.scored > 1 ? "s" : ""}` : "Rate titles to see this"} />
        <Stat label="On hold" value={t.paused} />
        <Stat label="Dropped" value={t.dropped} />
        <Stat label="Needs confirmation" value={t.needsConfirmation} />
        <Stat label="Favourites" value={t.favourites} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Favourite genres" note="Number of watched titles per genre (your mean score in the tooltip).">
          <ResponsiveContainer width="100%" height={Math.max(220, s.genres.slice(0, 10).length * 30)}>
            <BarChart data={s.genres.slice(0, 10)} layout="vertical" margin={{ left: 10, right: 16 }}>
              <XAxis type="number" allowDecimals={false} stroke={AXIS} fontSize={11} />
              <YAxis type="category" dataKey="name" stroke={AXIS} fontSize={12} width={95} />
              <Tooltip {...tooltip} formatter={(v, _n, p) => [`${v} titles${p.payload.meanScore ? ` · mean ${p.payload.meanScore}` : ""}`, "Watched"]} />
              <Bar dataKey="count" fill={ACCENT} radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Completed vs watching">
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={s.statusBreakdown} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="85%" paddingAngle={2} stroke="none">
                  {s.statusBreakdown.map((d) => <Cell key={d.name} fill={STATUS_COLORS[d.name] ?? AXIS} />)}
                </Pie>
                <Tooltip {...tooltip} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="w-full space-y-2 text-sm sm:w-48">
              {s.statusBreakdown.map((d) => (
                <li key={d.name} className="flex items-center gap-2"><span className="h-3 w-3 rounded" style={{ background: STATUS_COLORS[d.name] }} />{d.name}<span className="ml-auto font-bold">{d.value}</span></li>
              ))}
            </ul>
          </div>
        </ChartCard>

        <ChartCard title="Anime by release year">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={s.byReleaseYear}>
              <CartesianGrid vertical={false} stroke={AXIS} strokeOpacity={0.15} />
              <XAxis dataKey="year" stroke={AXIS} fontSize={11} />
              <YAxis allowDecimals={false} stroke={AXIS} fontSize={11} width={28} />
              <Tooltip {...tooltip} />
              <Bar dataKey="count" name="Titles" fill={ACCENT} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Score distribution" note={t.scored ? undefined : "No scores yet — rate titles from My Anime."}>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={s.scoreDistribution}>
              <CartesianGrid vertical={false} stroke={AXIS} strokeOpacity={0.15} />
              <XAxis dataKey="score" stroke={AXIS} fontSize={11} />
              <YAxis allowDecimals={false} stroke={AXIS} fontSize={11} width={28} />
              <Tooltip {...tooltip} />
              <Bar dataKey="count" name="Titles" fill="#f0b43c" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Monthly watching activity" note={anyActivity ? "Episodes logged per month over the last year." : "Activity is logged from now on as you update progress. Imported history has no dates."}>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={s.monthlyActivity}>
              <CartesianGrid vertical={false} stroke={AXIS} strokeOpacity={0.15} />
              <XAxis dataKey="month" tickFormatter={monthLabel} stroke={AXIS} fontSize={11} />
              <YAxis allowDecimals={false} stroke={AXIS} fontSize={11} width={28} />
              <Tooltip {...tooltip} labelFormatter={(m) => new Date(`${m}-01T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })} />
              <Bar dataKey="episodes" name="Episodes" fill={ACCENT} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Anime completed by year" note={s.undatedCompletions ? `${s.undatedCompletions} completed title${s.undatedCompletions > 1 ? "s have" : " has"} no completion date (e.g. imported history). Add dates in each entry to include them.` : undefined}>
          {s.byCompletionYear.length ? (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={s.byCompletionYear}>
                <CartesianGrid vertical={false} stroke={AXIS} strokeOpacity={0.15} />
                <XAxis dataKey="year" stroke={AXIS} fontSize={11} />
                <YAxis allowDecimals={false} stroke={AXIS} fontSize={11} width={28} />
                <Tooltip {...tooltip} />
                <Bar dataKey="count" name="Completed" fill="#34c780" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <p className="py-16 text-center text-sm text-muted">No dated completions yet.</p>}
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ChartCard title="Your highest rated">
          {s.topRated.length ? (
            <ol className="space-y-2">
              {s.topRated.map((r, i) => (
                <li key={r.id}>
                  <Link href={r.anilist_id ? `/anime/${r.anilist_id}` : "/my-anime"} className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-raised">
                    <span className="w-5 text-center font-display font-bold text-muted">{i + 1}</span>
                    <Cover src={r.cover} alt={r.title} className="h-12 w-9 rounded-md" />
                    <span className="flex-1 truncate text-sm font-semibold">{r.title}</span>
                    <span className="font-display font-bold text-accent">{r.score}</span>
                  </Link>
                </li>
              ))}
            </ol>
          ) : <p className="text-sm text-muted">Rate titles to build this list.</p>}
        </ChartCard>
        <ChartCard title="Formats">
          <div className="flex flex-wrap gap-2">
            {s.formats.map((f) => <span key={f.name} className="chip">{f.name}<span className="font-bold">{f.count}</span></span>)}
            {!s.formats.length && <p className="text-sm text-muted">No data yet.</p>}
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
