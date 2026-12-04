"use client";
import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Ban, Check, ChevronDown, Lightbulb, SearchX, ShieldCheck, FileText, Film, Image as ImageIcon, Loader2, MessageSquareQuote } from "lucide-react";
import type { Citation, Tier, Timings, Tokens } from "@/lib/api";
import { abs } from "@/lib/api";
import type { Turn } from "@/hooks/useSearchSession";
import { useTypewriter } from "@/hooks/useTypewriter";
import { Skeleton } from "./ui";
import { FlowTracker } from "./flow";
import { FeedbackBar, Recommendations } from "./extras";

const flow = { type: "spring", stiffness: 260, damping: 30, mass: 0.9 } as const;

/** Tier colors are constant across companies, so a refusal always looks like a refusal. */
export const TIERS: Record<Tier, { label: string; dot: string; rule: string; icon: typeof ShieldCheck; chip: string }> = {
  grounded: { label: "From your assigned materials", dot: "bg-emerald-500", rule: "border-emerald-500/40 bg-emerald-500/5", icon: ShieldCheck, chip: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  general: { label: "General sales knowledge", dot: "bg-amber-500", rule: "border-amber-500/50 bg-amber-500/5", icon: Lightbulb, chip: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  no_results: { label: "No results", dot: "bg-zinc-400", rule: "border-zinc-400/50 bg-zinc-500/5", icon: SearchX, chip: "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300" },
  out_of_scope: { label: "Out of scope", dot: "bg-rose-500", rule: "border-rose-500/40 bg-rose-500/5", icon: Ban, chip: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
};

function inline(text: string, onMarker: (m: string) => void, cites: Citation[]): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[E\d+\])/g).filter(Boolean).map((part, i) => {
    const m = part.match(/^\[(E\d+)\]$/);
    if (m) {
      const idx = cites.findIndex((c) => c.marker === m[1]);
      if (idx < 0) return null;
      return <button key={i} onClick={() => onMarker(m[1])}
        className="mx-0.5 inline-grid h-[18px] min-w-[18px] -translate-y-px place-items-center rounded-full grad px-1 text-[10px] font-semibold text-white transition hover:scale-110">{idx + 1}</button>;
    }
    return part.startsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>;
  });
}

function RichText({ text, cites, onMarker, caret }: { text: string; cites: Citation[]; onMarker: (m: string) => void; caret: boolean }) {
  const lines = text.split("\n").filter((l) => l.trim());
  return (
    <div className="space-y-2 text-[15px] leading-relaxed">
      {lines.map((ln, i) => {
        const b = ln.match(/^\s*[-*•]\s+(.*)/);
        const tail = i === lines.length - 1 && caret ? <span className="caret" /> : null;
        return b ? <p key={i} className="flex gap-2.5"><span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-muted" /><span>{inline(b[1], onMarker, cites)}{tail}</span></p>
          : <p key={i}>{inline(ln, onMarker, cites)}{tail}</p>;
      })}
    </div>
  );
}

function ThoughtTrace({ turn }: { turn: Turn }) {
  const [open, setOpen] = useState<boolean | null>(null);
  const isOpen = open ?? turn.status === "loading";   // open while thinking, folds away on its own once the answer starts
  const thinking = turn.status === "loading";
  return (
    <div className="card px-4 py-3">
      <button onClick={() => setOpen(!isOpen)} aria-expanded={isOpen} className="flex w-full items-center gap-2 text-sm text-muted transition hover:text-ink">
        {thinking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
        <span>{thinking ? "Thinking" : `Thought trace · ${turn.trace.length} steps`}</span>
        <motion.span className="ml-auto" animate={{ rotate: isOpen ? 180 : 0 }} transition={flow}><ChevronDown className="h-3.5 w-3.5" /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.ol initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={flow} className="overflow-hidden">
            <div className="mt-3 space-y-3 border-l border-line pl-4">
              {turn.trace.length === 0 && <Skeleton className="h-4 w-2/3" />}
              {turn.trace.map((s) => (
                <motion.li key={s.id} layout initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={flow} className="flex items-start gap-3 text-xs">
                  <span className="min-w-0 flex-1"><span className="font-medium text-ink">{s.title}</span><span className="block text-muted">{s.detail}</span></span>
                  {s.status === "running" ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" />
                    : s.ms != null && <span className="tabular-nums text-muted">{s.ms >= 1000 ? `${(s.ms / 1000).toFixed(1)}s` : `${Math.round(s.ms)}ms`}</span>}
                </motion.li>
              ))}
            </div>
          </motion.ol>
        )}
      </AnimatePresence>
    </div>
  );
}

function SourceCard({ c, n, active, i, onTranscript }: { c: Citation; n: number; active: boolean; i: number; onTranscript: (c: Citation) => void }) {
  const Icon = c.source === "feedback" ? MessageSquareQuote : c.kind === "segment" ? Film : c.kind === "image" ? ImageIcon : FileText;
  const tag = c.source === "feedback" ? "Your coach" : c.source === "submission" ? "Your recording" : null;
  const inner = (
    <>
      <div className="relative h-24 w-32 shrink-0 overflow-hidden rounded-xl bg-accent/10">
        {c.thumbnail_url ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={abs(c.thumbnail_url)} alt="" className="h-full w-full object-cover" />
          : <Icon className="absolute inset-0 m-auto h-6 w-6 text-accent-fg" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-medium"><span className="grad grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full text-[10px] font-semibold text-white">{n}</span><span className="truncate">{c.title}</span></p>
        <p className="mt-0.5 text-xs text-accent-fg">{c.label}</p>
        <p className="mt-1 line-clamp-2 text-xs text-muted">{c.snippet}</p>
        {c.kind === "segment" && <button onClick={() => onTranscript(c)} className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent-fg transition hover:bg-accent hover:text-white"><Film className="h-3 w-3" />Open transcript at {c.citation.start}</button>}
        {(tag || c.brands.length > 0) && <p className="mt-1.5 text-[10px] uppercase tracking-wider text-muted">{[tag, ...c.brands].filter(Boolean).join(" · ")}</p>}
      </div>
    </>
  );
  const cls = `lift card flex gap-3 !rounded-2xl p-3 ${active ? "!border-accent ring-4 ring-accent/20" : "hover:!border-accent/60"}`;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...flow, delay: i * 0.07 }}>
      {c.file_url ? <a id={`src-${c.marker}`} href={abs(c.file_url)} target="_blank" rel="noreferrer" className={cls}>{inner}</a>
        : <div id={`src-${c.marker}`} className={cls}>{inner}</div>}
    </motion.div>
  );
}

function Latency({ t, k }: { t?: Timings; k?: Tokens }) {
  if (!t?.total_ms) return null;
  const used = k && (k.total_input || k.total_output) ? ` · ${k.total_input.toLocaleString()} tokens in, ${k.total_output.toLocaleString()} out` : "";
  const bits = [["route + retrieve", t.route_and_retrieve_wall_ms], ["answer", t.answer_ms ?? t.general_ms], ["first token", t.first_token_ms]] as const;
  return <p className="mt-5 border-t border-line/70 pt-3 text-xs tabular-nums text-muted"><span className="font-semibold text-ink">{(t.total_ms / 1000).toFixed(1)}s</span>{bits.map(([l, v]) => v ? ` · ${l} ${(v / 1000).toFixed(1)}s` : "")}{used}</p>;
}

export function TurnView({ turn, userId, onTranscript }: { turn: Turn; userId: string; onTranscript: (c: Citation) => void }) {
  const [active, setActive] = useState<string | null>(null);
  const done = turn.status === "done" || turn.status === "error";
  const shown = useTypewriter(turn.text, done);
  const tier = turn.tier ? TIERS[turn.tier] : null;
  const jump = (m: string) => {
    setActive(m);
    document.getElementById(`src-${m}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => setActive(null), 1600);
  };
  return (
    <motion.article layout="position" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={flow} className="space-y-4">
      <div className="flex justify-end"><p className="grad max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-accent/25">{turn.query}</p></div>
      <FlowTracker turn={turn} />
      <ThoughtTrace turn={turn} />
      <AnimatePresence mode="wait" initial={false}>
        {turn.status === "error" ? (
          <motion.p key="err" role="alert" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card p-4 text-sm text-rose-600 dark:text-rose-300">{turn.error}</motion.p>
        ) : !turn.text && !done ? (
          <motion.div key="sk" exit={{ opacity: 0 }} className="space-y-2.5"><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-4/5" /><Skeleton className="h-4 w-1/2" /></motion.div>
        ) : (
          <motion.div key="ans" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={flow}
            className={`card p-6 ${tier?.rule ?? ""}`}>
            {tier && <p className={`mb-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${tier.chip}`}><tier.icon className="h-3.5 w-3.5" />{tier.label}</p>}
            {turn.tier === "general" && <p className="mb-4 flex gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-200"><Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0" />This is general sales knowledge, not from your company materials.</p>}
            <RichText text={shown} cites={turn.citations} onMarker={jump} caret={!done || shown.length < turn.text.length} />
            {done && <Latency t={turn.timings} k={turn.tokens} />}
          </motion.div>
        )}
      </AnimatePresence>
      {turn.citations.length > 0 && (
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted">Sources · {turn.citations.length}</p>
          <div className="grid gap-2 md:grid-cols-2">{turn.citations.map((c, i) => <SourceCard key={c.marker} c={c} n={i + 1} i={i} active={active === c.marker} onTranscript={onTranscript} />)}</div>
        </div>
      )}
      {done && turn.status === "done" && <FeedbackBar userId={userId} turn={turn} />}
      <Recommendations userId={userId} turn={turn} />
    </motion.article>
  );
}
