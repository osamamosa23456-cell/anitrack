"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AlertTriangle, Loader2, X } from "lucide-react";
import { STATUS_LABEL, type EntryStatus } from "@/lib/types";

export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-4 w-4 animate-spin", className)} />;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Section({ title, href, linkLabel = "See all", children, className }: { title: string; href?: string; linkLabel?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("mb-10", className)}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold">{title}</h2>
        {href && <Link href={href} className="text-sm font-semibold text-muted hover:text-accent">{linkLabel} →</Link>}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: React.ReactNode; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 text-muted">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {body && <p className="mt-1 max-w-md text-sm text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="card flex items-start gap-3 border-accent/40 p-4 text-sm">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
      <div className="flex-1">
        <p className="font-semibold">Couldn’t load this</p>
        <p className="text-muted">{message}</p>
      </div>
      {retry && <button onClick={retry} className="btn-outline py-1">Retry</button>}
    </div>
  );
}

export function CardGridSkeleton({ n = 12 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i}>
          <div className="skeleton aspect-[3/4]" />
          <div className="skeleton mt-2 h-4 w-4/5" />
        </div>
      ))}
    </div>
  );
}

const STATUS_STYLE: Record<EntryStatus, string> = {
  WATCHING: "bg-accent text-accent-fg",
  COMPLETED: "bg-emerald-700 text-white",
  PLANNING: "bg-sky-700 text-white",
  PAUSED: "bg-rose-300 text-black",
  DROPPED: "bg-zinc-500/90 text-white",
  NEEDS_CONFIRMATION: "bg-violet-700 text-white",
  NEEDS_REVIEW: "bg-violet-700 text-white",
  NOT_WATCHED: "bg-zinc-700/90 text-zinc-100",
  NOT_INTERESTED: "bg-zinc-800/90 text-zinc-300",
};
export const STATUS_DOT: Record<EntryStatus, string> = {
  WATCHING: "bg-accent", COMPLETED: "bg-ok", PLANNING: "bg-sky-500", PAUSED: "bg-rose-300", DROPPED: "bg-zinc-500",
  NEEDS_CONFIRMATION: "bg-violet-500", NEEDS_REVIEW: "bg-violet-500", NOT_WATCHED: "bg-zinc-600", NOT_INTERESTED: "bg-zinc-700",
};

export function StatusBadge({ status, className }: { status: EntryStatus; className?: string }) {
  return <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide", STATUS_STYLE[status], className)}>{STATUS_LABEL[status]}</span>;
}

export function ProgressBar({ value, max, className }: { value: number; max: number | null; className?: string }) {
  const pct = max ? Math.min(100, (value / max) * 100) : value > 0 ? 35 : 0;
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-raised", className)}>
      <div className={cn("h-full rounded-full bg-accent transition-all duration-500", !max && "opacity-50")} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open || !mounted) return null;
  // Rendered into <body> so animated/transformed parents can't trap the fixed overlay.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn("card max-h-[92dvh] w-full animate-fade-up overflow-y-auto rounded-b-none sm:rounded-2xl", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface/95 px-5 py-3 backdrop-blur">
          <h2 className="truncate pr-4 text-base font-bold">{title}</h2>
          <button onClick={onClose} className="btn-ghost p-1.5" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}
