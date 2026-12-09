"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, LogOut, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Preferences, Profile } from "@/lib/types";
import { useProfile, useTracker } from "@/components/providers";
import { cn, PageHeader, Spinner } from "@/components/ui";

const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

function Card({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="text-base font-bold">{title}</h2>
      {desc && <p className="mt-0.5 text-sm text-muted">{desc}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-xl bg-raised p-1 text-sm font-semibold">
      {options.map(([k, v]) => (
        <button key={k} onClick={() => onChange(k)} className={cn("rounded-lg px-3 py-1.5 transition", value === k ? "bg-surface shadow" : "text-muted")}>{v}</button>
      ))}
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { profile, email, save } = useProfile();
  const { entries } = useTracker();
  const [name, setName] = useState("");
  const [prefs, setPrefs] = useState<Record<keyof Preferences, string> | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setName(profile.display_name ?? "");
    const p = profile.preferences;
    setPrefs({
      referenceAnime: p.referenceAnime.join("\n"),
      likes: p.likes.join("\n"),
      dislikes: p.dislikes.join("\n"),
      romance: p.romance,
      preferredFromYear: p.preferredFromYear ? String(p.preferredFromYear) : "",
      prefersMultipleSeasons: p.prefersMultipleSeasons ? "yes" : "no",
      notes: p.notes,
    });
  }, [profile]);

  if (!profile || !prefs) return <div className="grid h-60 place-items-center"><Spinner className="h-6 w-6" /></div>;

  const savePrefs = async () => {
    setSaving(true);
    await save({
      preferences: {
        referenceAnime: lines(prefs.referenceAnime),
        likes: lines(prefs.likes),
        dislikes: lines(prefs.dislikes),
        romance: prefs.romance,
        preferredFromYear: prefs.preferredFromYear ? Number(prefs.preferredFromYear) : null,
        prefersMultipleSeasons: prefs.prefersMultipleSeasons === "yes",
        notes: prefs.notes,
      },
    } as Partial<Profile>);
    setSaving(false);
  };

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), profile, entries }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `anitrack-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const field = (k: keyof Preferences, label: string, rows = 4, hint?: string) => (
    <div>
      <label className="label" htmlFor={k}>{label}</label>
      <textarea id={k} rows={rows} className="input" value={prefs[k]} onChange={(e) => setPrefs({ ...prefs, [k]: e.target.value })} />
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Profile & Settings" />
      <div className="flex flex-col gap-5">
        <Card title="Profile">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="label" htmlFor="dn">Display name</label>
              <input id="dn" className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <button className="btn-primary" onClick={() => save({ display_name: name })}>Save</button>
          </div>
          <p className="mt-3 text-sm text-muted">Signed in as {email}</p>
        </Card>

        <Card title="Appearance & display">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold">Theme</span>
              <Segmented value={profile.theme} options={[["dark", "Dark"], ["light", "Light"]]} onChange={(v) => save({ theme: v })} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold">Title language</span>
              <Segmented value={profile.title_language} options={[["english", "English"], ["romaji", "Romaji"]]} onChange={(v) => save({ title_language: v })} />
            </div>
          </div>
        </Card>

        <Card title="Spoilers" desc="Controls how the AI assistant and tag lists handle spoilers.">
          <Segmented
            value={profile.spoiler_level}
            options={[["none", "No spoilers"], ["minor", "Minor OK"], ["all", "Allow spoilers"]]}
            onChange={(v) => save({ spoiler_level: v })}
          />
          <p className="mt-2 text-xs text-muted">
            {profile.spoiler_level === "none" ? "The AI asks before revealing any major twist or ending." : profile.spoiler_level === "minor" ? "Premise-level details are fine; major twists still need your OK." : "The AI may discuss plot details, with a warning before endings."}
          </p>
        </Card>

        <Card title="Your anime taste profile" desc="Used by Ask AI and the taste-match engine for every recommendation. One item per line.">
          <div className="grid gap-4">
            {field("referenceAnime", "Reference anime", 4, "Your favourite benchmarks. Titles here weigh most in taste matching.")}
            {field("likes", "What you enjoy", 7)}
            {field("dislikes", "What to avoid", 3)}
            {field("romance", "Romance preference", 2)}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="yr">Prefer anime from year</label>
                <input id="yr" type="number" className="input" value={prefs.preferredFromYear} onChange={(e) => setPrefs({ ...prefs, preferredFromYear: e.target.value })} placeholder="e.g. 2020" />
              </div>
              <div>
                <span className="label">Prefer multiple seasons</span>
                <Segmented value={prefs.prefersMultipleSeasons} options={[["yes", "Yes"], ["no", "No preference"]]} onChange={(v) => setPrefs({ ...prefs, prefersMultipleSeasons: v })} />
              </div>
            </div>
            {field("notes", "Anything else the AI should know", 3)}
            <div><button className="btn-primary" onClick={savePrefs} disabled={saving}>{saving ? <Spinner /> : <Save className="h-4 w-4" />}Save taste profile</button></div>
          </div>
        </Card>

        <Card title="Your data">
          <div className="flex flex-wrap gap-2">
            <button className="btn-outline" onClick={exportData}><Download className="h-4 w-4" />Export list (JSON)</button>
            <button className="btn-outline" onClick={async () => { await createClient().auth.signOut(); router.push("/login"); router.refresh(); }}><LogOut className="h-4 w-4" />Sign out</button>
          </div>
          <p className="mt-3 text-xs text-muted">Anime metadata and artwork come from AniList. Your list, scores, notes and chats are stored privately in your own Supabase database.</p>
        </Card>
      </div>
    </div>
  );
}
