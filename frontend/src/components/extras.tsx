"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Dumbbell, Send, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { abs, getJson, postJson, type Citation, type Recommendation, type Transcript } from "@/lib/api";
import type { Turn } from "@/hooks/useSearchSession";
import { Skeleton } from "./ui";

const flow = { type: "spring", stiffness: 260, damping: 30 } as const;
const secs = (t: string) => t.split(":").reduce((a, p) => a * 60 + Number(p), 0);

/** Thumbs under each answer. Sent to the feedback loop: a thumbs-down becomes a draft eval case after human review. */
export function FeedbackBar({ userId, turn }: { userId: string; turn: Turn }) {
  const [state, setState] = useState<"idle" | "asking" | "sent">("idle");
  const [comment, setComment] = useState("");
  const send = async (helpful: boolean, note?: string) => {
    setState("sent");
    try { await postJson("/feedback", { user_id: userId, query: turn.query, tier: turn.tier, helpful, comment: note || null, citations: turn.citations.map((c) => c.label) }); } catch { /* feedback is best-effort */ }
  };
  if (state === "sent") return <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-xs text-muted">Thanks, this helps us improve the answers.</motion.p>;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
      <span>Was this helpful?</span>
      <button onClick={() => send(true)} aria-label="Helpful" className="card grid h-8 w-8 place-items-center !rounded-full transition hover:!border-emerald-500 hover:text-emerald-600"><ThumbsUp className="h-3.5 w-3.5" /></button>
      <button onClick={() => setState("asking")} aria-label="Not helpful" className="card grid h-8 w-8 place-items-center !rounded-full transition hover:!border-rose-500 hover:text-rose-600"><ThumbsDown className="h-3.5 w-3.5" /></button>
      <AnimatePresence>
        {state === "asking" && (
          <motion.form initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} onSubmit={(e) => { e.preventDefault(); send(false, comment); }} className="flex items-center gap-1.5">
            <input autoFocus value={comment} onChange={(e) => setComment(e.target.value)} placeholder="What was wrong? (optional)" maxLength={300} className="card w-56 !rounded-full px-3 py-1.5 text-xs outline-none focus:!border-accent" />
            <button type="submit" aria-label="Send feedback" className="grad grid h-8 w-8 place-items-center rounded-full text-white"><Send className="h-3.5 w-3.5" /></button>
          </motion.form>)}
      </AnimatePresence>
    </div>
  );
}

/** What to look at next: related lessons in the user's own scope, and a recording the coach scored low. */
export function Recommendations({ userId, turn }: { userId: string; turn: Turn }) {
  const [items, setItems] = useState<Recommendation[] | null>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (turn.status !== "done" || asked.current) return;
    asked.current = true;
    const exclude = turn.citations.map((c) => c.asset_id).join(",");
    getJson<Recommendation[]>(`/users/${userId}/recommendations?query=${encodeURIComponent(turn.query)}&exclude=${exclude}`).then(setItems).catch(() => setItems([]));
  }, [turn.status, turn.query, turn.citations, userId]);
  if (turn.status !== "done" || turn.tier === "out_of_scope") return null;
  if (!items) return <Skeleton className="h-16 rounded-2xl" />;
  if (items.length === 0) return null;
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">Keep learning</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((r, i) => (
          <motion.div key={r.title + i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ ...flow, delay: i * 0.06 }} className="card flex gap-3 !rounded-2xl p-3">
            <span className={`grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl ${r.kind === "practice" ? "bg-amber-500/15 text-amber-600" : "bg-accent/10 text-accent-fg"}`}>
              {r.thumbnail_url ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={abs(r.thumbnail_url)} alt="" className="h-full w-full object-cover" /> : r.kind === "practice" ? <Dumbbell className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}
            </span>
            <div className="min-w-0"><p className="truncate text-sm font-medium">{r.title}</p><p className="line-clamp-2 text-xs text-muted">{r.reason}</p></div>
          </motion.div>))}
      </div>
    </div>
  );
}

/** The dataset has transcripts, not video files, so the cited moment is shown in context with the cited segment highlighted. */
export function TranscriptDrawer({ userId, cite, onClose }: { userId: string; cite: Citation | null; onClose: () => void }) {
  const [data, setData] = useState<Transcript | null>(null);
  const [failed, setFailed] = useState(false);
  const hit = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    setData(null); setFailed(false);
    if (cite) getJson<Transcript>(`/assets/${cite.asset_id}/transcript?user_id=${userId}`).then(setData).catch(() => setFailed(true));
  }, [cite, userId]);
  useEffect(() => { if (data) setTimeout(() => hit.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 250); }, [data]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const from = cite?.citation.start ? secs(cite.citation.start) : -1, to = cite?.citation.end ? secs(cite.citation.end) : -1;
  let marked = false;
  return (
    <AnimatePresence>
      {cite && (<>
        <motion.div key="bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]" />
        <motion.aside key="panel" role="dialog" aria-label="Transcript" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={flow}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-line bg-bg shadow-2xl">
          <div className="flex items-start gap-3 border-b border-line p-5">
            <div className="min-w-0 flex-1"><p className="text-xs font-semibold uppercase tracking-widest text-accent-fg">Transcript</p><p className="truncate font-semibold">{cite.title}</p><p className="text-xs text-muted">Cited moment {cite.citation.start} - {cite.citation.end}</p></div>
            <button onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"><X className="h-4 w-4" /></button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            {failed && <p className="text-sm text-muted">This transcript is not available.</p>}
            {!data && !failed && <div className="space-y-3"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>}
            {data && (
              <ol className="space-y-2">
                {data.segments.map((s, i) => {
                  const on = secs(s.start) >= from && secs(s.end) <= to;
                  const ref = on && !marked ? ((marked = true), hit) : undefined;
                  return (
                    <li key={i} ref={ref} className={`rounded-xl border p-3 text-sm transition ${on ? "border-accent bg-accent/10" : "border-transparent"}`}>
                      <p className="mb-0.5 flex items-center gap-2 text-[11px] font-semibold text-muted"><span className={`tabular-nums ${on ? "text-accent-fg" : ""}`}>{s.start} - {s.end}</span>{s.speaker && <span>{s.speaker}</span>}{on && <span className="grad rounded-full px-2 py-0.5 text-[10px] text-white">cited</span>}</p>
                      <p className={on ? "" : "text-muted"}>{s.text}</p>
                    </li>);
                })}
              </ol>)}
          </div>
        </motion.aside></>)}
    </AnimatePresence>
  );
}
