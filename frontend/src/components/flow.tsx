"use client";
import { motion } from "framer-motion";
import { Brain, Check, Database, Layers, Minus, ShieldCheck, Sparkles, User, type LucideIcon } from "lucide-react";
import { STAGES, flowState, type StageId, type StageStatus } from "@/lib/flow";
import type { Turn } from "@/hooks/useSearchSession";

const ICON: Record<StageId, LucideIcon> = { ask: User, scope: Database, route: Brain, retrieve: Layers, answer: Sparkles, tier: ShieldCheck };
const fmt = (ms?: number) => (ms == null ? "" : ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`);

function Segment({ to }: { to: StageStatus }) {
  // The bar between two stages fills when the next stage has started, and carries a moving dot while it is in progress.
  const fill = to === "pending" ? 0 : 100;
  return (
    <div className="relative mx-1 mt-[18px] h-1 flex-1 overflow-hidden rounded-full bg-line">
      <motion.div className="grad absolute inset-y-0 left-0" initial={false} animate={{ width: `${fill}%`, opacity: to === "skipped" ? 0.25 : 1 }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
      {to === "active" && <span className="flow-dot absolute top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-white shadow" />}
    </div>
  );
}

/** A progress bar through the real architecture: each stage lights up as its event arrives from the server. */
export function FlowTracker({ turn }: { turn: Turn }) {
  const { status, ms } = flowState(turn);
  return (
    <div className="card px-4 py-3" aria-label="Request flow">
      <div className="flex items-start">
        {STAGES.map((s, i) => {
          const st = status[s.id], I = ICON[s.id];
          return (
            <div key={s.id} className="flex flex-1 items-start last:flex-none">
              <div className="flex w-14 flex-col items-center text-center">
                <motion.span animate={{ scale: st === "active" ? 1.1 : 1 }} transition={{ type: "spring", stiffness: 300, damping: 18 }}
                  className={`relative grid h-10 w-10 place-items-center rounded-full border-2 transition-colors ${
                    st === "done" ? "grad border-transparent text-white" : st === "active" ? "border-accent bg-surface text-accent-fg" : st === "skipped" ? "border-dashed border-line text-muted" : "border-line text-muted"}`}>
                  {st === "active" && <span className="absolute inset-0 animate-ping rounded-full bg-accent/30" />}
                  {st === "done" ? <Check className="h-4 w-4" /> : st === "skipped" ? <Minus className="h-4 w-4" /> : <I className="h-4 w-4" />}
                </motion.span>
                <span className={`mt-1 text-[11px] font-semibold ${st === "pending" ? "text-muted" : ""}`}>{s.label}</span>
                <span className="text-[10px] leading-tight text-muted">{st === "skipped" ? "skipped" : ms[s.id] != null ? fmt(ms[s.id]) : s.where}</span>
              </div>
              {i < STAGES.length - 1 && <Segment to={status[STAGES[i + 1].id]} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
