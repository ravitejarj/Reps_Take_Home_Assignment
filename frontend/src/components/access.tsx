"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, ChevronDown, Mic, ShieldCheck } from "lucide-react";
import type { Profile, Suggestion } from "@/lib/api";
import { abs } from "@/lib/api";
import { initials } from "@/lib/themes";
import { Skeleton } from "./ui";

const flow = { type: "spring", stiffness: 260, damping: 30 } as const;

export function AccessPanel({ profile }: { profile: Profile | null }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!profile) return <div className="space-y-3"><Skeleton className="h-12" /><Skeleton className="h-32" /></div>;
  return (
    <motion.aside initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={flow} className="space-y-4 text-sm">
      <div className="card p-5">
      <div className="flex items-center gap-3">
        <span className="grad grid h-12 w-12 place-items-center rounded-2xl text-sm font-semibold text-white shadow-md shadow-accent/30">{initials(profile.display_name)}</span>
        <div className="min-w-0"><p className="truncate font-medium">{profile.display_name}</p><p className="truncate text-xs text-muted">{profile.role} · {profile.company.name}</p></div>
      </div>
      <p className="mt-4 flex gap-2 rounded-xl bg-emerald-500/10 p-2.5 text-xs text-emerald-800 dark:text-emerald-200"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />Searches run only inside the material below. Nothing else is reachable.</p>
      </div>

      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-semibold"><BookOpen className="h-4 w-4 text-accent-fg" />Assigned courses</h2>
        {profile.plays.length === 0 ? <p className="mt-2 text-muted">Nothing assigned. Company questions return no results.</p> : (
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {profile.plays.map((p) => (
              <li key={p.id}>
                <button onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id} className="flex w-full items-center gap-2 py-2.5 text-left transition hover:text-accent-fg">
                  <span className="flex-1">{p.title}</span>
                  <motion.span animate={{ rotate: open === p.id ? 180 : 0 }} transition={flow}><ChevronDown className="h-4 w-4 text-muted" /></motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {open === p.id && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={flow} className="overflow-hidden">
                      <div className="space-y-2 pb-3">
                        {p.reps.filter((r) => r.type === "watch").map((r) => (
                          <div key={r.id} className="flex items-center gap-2.5 text-xs text-muted">
                            <span className="h-8 w-11 shrink-0 overflow-hidden rounded bg-surface-2">
                              {r.thumbnail_url && /* eslint-disable-next-line @next/next/no-img-element */ <img src={abs(r.thumbnail_url)} alt="" className="h-full w-full object-cover" />}
                            </span><span className="truncate">{r.title}</span>
                          </div>))}
                      </div>
                    </motion.div>)}
                </AnimatePresence>
              </li>))}
          </ul>)}
      </section>

      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-semibold"><Mic className="h-4 w-4 text-accent-fg" />My recordings</h2>
        {profile.submissions.length === 0 ? <p className="mt-2 text-muted">None yet.</p> : (
          <ul className="mt-2 space-y-1.5">{profile.submissions.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-2"><span className="truncate">{s.title}</span>{s.score != null && <span className="rounded-md bg-accent/15 px-1.5 py-0.5 text-xs font-bold text-accent-fg">{s.score}/10</span>}</li>))}</ul>)}
      </section>
    </motion.aside>
  );
}

const KIND: Record<Suggestion["kind"], string> = { knowledge: "Training", history: "Recordings", general: "General", proprietary: "Company", out_of_scope: "Off topic" };
export function Suggestions({ items, onPick, disabled }: { items: Suggestion[] | null; onPick: (q: string) => void; disabled: boolean }) {
  if (!items) return <div className="flex gap-2"><Skeleton className="h-8 w-48 rounded-full" /><Skeleton className="h-8 w-40 rounded-full" /></div>;
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((s, i) => (
        <motion.button key={s.text} disabled={disabled} onClick={() => onPick(s.text)} title={KIND[s.kind]}
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ ...flow, delay: 0.1 + i * 0.05 }} whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}
          className="card !rounded-full px-3.5 py-2 text-sm text-muted transition-colors hover:border-accent hover:bg-accent/10 hover:text-ink disabled:opacity-50">
          <span className="mr-1.5 text-[10px] font-bold uppercase tracking-wider text-accent-fg">{KIND[s.kind]}</span>{s.text}
        </motion.button>))}
    </div>
  );
}
