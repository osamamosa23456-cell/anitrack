import { BRAND } from "@/lib/brand";

export const dynamic = "force-dynamic";

export default function Setup() {
  const supa = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const ai = Boolean(process.env.ANTHROPIC_API_KEY);
  const Row = ({ ok, name, hint }: { ok: boolean; name: string; hint: string }) => (
    <li className="flex items-start gap-3 rounded-xl border border-line p-3">
      <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${ok ? "bg-ok" : "bg-accent"}`} />
      <div><p className="font-mono text-sm font-semibold">{name}</p><p className="text-xs text-muted">{ok ? "Configured" : hint}</p></div>
    </li>
  );
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-3xl font-bold">Set up {BRAND.name}</h1>
      <p className="mt-2 text-muted">A few environment variables are needed before the app can run. Add them to <code>.env.local</code> (local) or your host’s environment settings, then restart.</p>
      <ul className="mt-6 flex flex-col gap-2">
        <Row ok={supa} name="NEXT_PUBLIC_SUPABASE_URL" hint="Supabase → Project Settings → API → Project URL" />
        <Row ok={supa} name="NEXT_PUBLIC_SUPABASE_ANON_KEY" hint="Supabase → Project Settings → API → anon public key" />
        <Row ok={ai} name="ANTHROPIC_API_KEY" hint="console.anthropic.com → API Keys (needed for Ask AI only)" />
      </ul>
      <p className="mt-6 text-sm text-muted">Also run <code>supabase/schema.sql</code> in the Supabase SQL editor once. Full steps are in README.md.</p>
      {supa && <a href="/login" className="btn-primary mt-6">Continue to sign in</a>}
    </main>
  );
}
