"use client";
import { motion } from "framer-motion";
import { Activity, Coins, Gauge } from "lucide-react";
import type { Tier } from "@/lib/api";
import type { Turn } from "@/hooks/useSearchSession";
import { TIERS } from "./answer";

const ORDER: Tier[] = ["grounded", "general", "no_results", "out_of_scope"];
const BAR: Record<Tier, string> = { grounded: "bg-emerald-500", general: "bg-amber-500", no_results: "bg-zinc-400", out_of_scope: "bg-rose-500" };
const n = (v: number) => v.toLocaleString();
const sec = (ms?: number | null) => (ms == null ? "-" : ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`);

function Bar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between text-xs"><span className="text-muted">{label}</span><span className="tabular-nums">{n(value)}</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <motion.div className={`h-full rounded-full ${color}`} initial={false} animate={{ width: `${max ? Math.max(3, (value / max) * 100) : 0}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
      </div>
    </div>
  );
}

/** Everything that happened in this session, at a glance. Tier colors match the answer cards. */
export function SessionSummary({ turns }: { turns: Turn[] }) {
  const done = turns.filter((t) => t.status === "done");
  const count = (t: Tier) => done.filter((x) => x.tier === t).length;
  const tokIn = done.reduce((s, t) => s + (t.tokens?.total_input ?? 0), 0);
  const tokOut = done.reduce((s, t) => s + (t.tokens?.total_output ?? 0), 0);
  const avg = done.length ? done.reduce((s, t) => s + (t.timings?.total_ms ?? 0), 0) / done.length : null;
  const last = done[0];
  const lt = last?.timings, lk = last?.tokens;
  const stageMax = Math.max(lt?.scope_ms ?? 0, lt?.route_and_retrieve_wall_ms ?? 0, lt?.answer_ms ?? lt?.general_ms ?? 0, 1);

  return (
    <aside className="space-y-4 text-sm" aria-label="Session summary">
      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-semibold"><Activity className="h-4 w-4 text-accent-fg" />This session</h2>
        <p className="mt-2 flex items-baseline gap-2"><span className="grad-text text-3xl font-semibold tabular-nums">{done.length}</span><span className="text-xs text-muted">question{done.length === 1 ? "" : "s"} answered</span></p>
        <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-surface-2">
          {ORDER.map((t) => count(t) > 0 && <motion.div key={t} layout className={BAR[t]} style={{ width: `${(count(t) / done.length) * 100}%` }} />)}
        </div>
        <ul className="mt-3 space-y-1.5">
          {ORDER.map((t) => (
            <li key={t} className="flex items-center gap-2 text-xs">
              <span className={`h-2.5 w-2.5 rounded-full ${BAR[t]}`} /><span className="flex-1">{TIERS[t].label}</span>
              <span className={`rounded-md px-1.5 py-0.5 font-semibold tabular-nums ${count(t) ? TIERS[t].chip : "text-muted"}`}>{count(t)}</span>
            </li>))}
        </ul>
      </section>

      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-semibold"><Coins className="h-4 w-4 text-accent-fg" />Tokens</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-sky-500/10 p-2.5"><p className="text-lg font-semibold tabular-nums text-sky-700 dark:text-sky-300">{n(tokIn)}</p><p className="text-[11px] text-muted">in (prompt)</p></div>
          <div className="rounded-xl bg-orange-500/10 p-2.5"><p className="text-lg font-semibold tabular-nums text-orange-700 dark:text-orange-300">{n(tokOut)}</p><p className="text-[11px] text-muted">out (reply)</p></div>
        </div>
        {lk && (
          <div className="mt-4 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">Last question</p>
            <Bar label="Router in" value={lk.router.input} max={Math.max(lk.router.input, lk.answer.input, 1)} color="bg-sky-500" />
            <Bar label="Answer in" value={lk.answer.input} max={Math.max(lk.router.input, lk.answer.input, 1)} color="bg-sky-500" />
            <Bar label="Out (router + answer)" value={lk.total_output} max={Math.max(lk.router.input, lk.answer.input, 1)} color="bg-orange-500" />
          </div>)}
        {!lk && <p className="mt-3 text-xs text-muted">Counts appear after the first answer. Refusals use only the router call.</p>}
      </section>

      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-semibold"><Gauge className="h-4 w-4 text-accent-fg" />Speed</h2>
        <p className="mt-2 text-xs text-muted">Average per question: <span className="font-semibold text-ink">{sec(avg)}</span></p>
        {last && lt && (
          <div className="mt-3 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">Last question · {sec(lt.total_ms)}</p>
            <Bar label="Access (Postgres)" value={lt.scope_ms ?? 0} max={stageMax} color="bg-emerald-500" />
            <Bar label="Route + retrieve" value={lt.route_and_retrieve_wall_ms ?? 0} max={stageMax} color="bg-sky-500" />
            <Bar label="Answer (Gemini)" value={lt.answer_ms ?? lt.general_ms ?? 0} max={stageMax} color="bg-orange-500" />
          </div>)}
      </section>
    </aside>
  );
}
