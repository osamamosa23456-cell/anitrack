"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { BRAND } from "@/lib/brand";
import { Spinner } from "@/components/ui";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<"signin" | "signup" | "magic">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(
    params.get("error") ? { kind: "err", text: "That sign-in link is invalid or expired. Please try again." } : null,
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const supabase = createClient();
    const redirect = `${window.location.origin}/auth/callback`;
    try {
      if (mode === "magic") {
        const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        setMsg({ kind: "ok", text: "Check your email for a sign-in link." });
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        if (data.session) { router.push("/"); router.refresh(); }
        else setMsg({ kind: "ok", text: "Account created. Confirm your email, then sign in." });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push(params.get("next") ?? "/");
        router.refresh();
      }
    } catch (err) {
      setMsg({ kind: "err", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card w-full max-w-sm p-6 shadow-2xl">
      <div className="mb-6 flex rounded-xl bg-raised p-1 text-sm font-semibold">
        {(["signin", "signup", "magic"] as const).map((m) => (
          <button type="button" key={m} onClick={() => setMode(m)} className={`flex-1 rounded-lg py-1.5 transition ${mode === m ? "bg-surface shadow" : "text-muted"}`}>
            {m === "signin" ? "Sign in" : m === "signup" ? "Sign up" : "Email link"}
          </button>
        ))}
      </div>
      <label className="label" htmlFor="email">Email</label>
      <input id="email" type="email" required autoComplete="email" className="input mb-4" value={email} onChange={(e) => setEmail(e.target.value)} />
      {mode !== "magic" && (
        <>
          <label className="label" htmlFor="pw">Password</label>
          <input id="pw" type="password" required minLength={6} autoComplete={mode === "signup" ? "new-password" : "current-password"} className="input mb-4" value={password} onChange={(e) => setPassword(e.target.value)} />
        </>
      )}
      <button className="btn-primary w-full py-2.5" disabled={busy}>
        {busy && <Spinner />}{mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send link"}
      </button>
      {msg && <p className={`mt-4 text-sm ${msg.kind === "ok" ? "text-ok" : "text-accent"}`}>{msg.text}</p>}
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[720px] -translate-x-1/2 rounded-full bg-accent/25 blur-[120px]" />
      <div className="relative mb-8 text-center">
        <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-accent font-display text-xl font-extrabold text-accent-fg">{BRAND.short}</span>
        <h1 className="text-3xl font-bold">{BRAND.name}</h1>
        <p className="mt-1 text-muted">{BRAND.tagline}</p>
      </div>
      <Suspense><LoginForm /></Suspense>
    </main>
  );
}
