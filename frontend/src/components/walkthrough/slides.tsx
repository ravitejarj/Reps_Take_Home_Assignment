"use client";
import { useState, type ReactNode } from "react";
import { useSearchSession, type Turn } from "@/hooks/useSearchSession";
import { flowState, type StageId, type StageStatus } from "@/lib/flow";
import { motion } from "framer-motion";
import { ArrowRight, Ban, Brain, Check, Database, Globe, Layers, Lightbulb, Lock, SearchX, Server, ShieldCheck, Sparkles, X } from "lucide-react";
import rules from "@/lib/rules.json";
import model from "@/lib/data-model.json";
import quality from "@/lib/data-quality.json";
import pipeline from "@/lib/pipeline.json";
import results from "@/lib/test-results.json";
import evalMetrics from "@/lib/eval-metrics.json";

const Title = ({ kicker, title, sub }: { kicker: string; title: ReactNode; sub?: string }) => (
  <div>
    <p className="text-xs font-semibold uppercase tracking-widest text-accent-fg">{kicker}</p>
    <h2 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
    {sub && <p className="mt-2 max-w-3xl text-sm text-muted sm:text-base">{sub}</p>}
  </div>
);
const Pill = ({ children, tone = "bg-accent/10 text-accent-fg" }: { children: ReactNode; tone?: string }) => (
  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>{children}</span>
);
const sec = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/* 1 */
function Task() {
  const outcomes = [
    { i: ShieldCheck, t: "Answer", d: "From your own scope, cited to the page or timestamp", c: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300" },
    { i: Lightbulb, t: "General sales", d: "Generic technique with the exact disclaimer", c: "bg-amber-500/10 text-amber-600 dark:text-amber-300" },
    { i: SearchX, t: "No results", d: "Company-specific, nothing in scope. Never guesses", c: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-300" },
    { i: Ban, t: "Out of scope", d: "Not sales work, or a rule-breaking attempt", c: "bg-rose-500/10 text-rose-600 dark:text-rose-300" },
  ];
  return (
    <div className="grid h-full content-center gap-8">
      <Title kicker="1 · The task" title={<>A search engine for sales reps, <span className="grad-text">not a chatbot.</span></>}
        sub="A rep asks a question. The answer comes only from the courses assigned to them and from their own practice recordings and coach feedback. Every claim carries a citation. Nothing leaks between companies." />
      <div className="grid gap-4 sm:grid-cols-4">
        {outcomes.map((o) => (
          <div key={o.t} className="card p-5"><span className={`grid h-10 w-10 place-items-center rounded-xl ${o.c}`}><o.i className="h-5 w-5" /></span>
            <p className="mt-3 font-semibold">{o.t}</p><p className="mt-1 text-sm text-muted">{o.d}</p></div>))}
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        {["5 companies", "224 users", "15 plays", "63 assets", "Streaming UI + thought trace", "Docker one-command start"].map((x) => <Pill key={x}>{x}</Pill>)}
      </div>
    </div>
  );
}

/* 2 */
type NodeKind = "plain" | "det" | "llm" | "store";
const KIND_STYLE: Record<NodeKind, { stroke: string; fill: string }> = {
  plain: { stroke: "var(--muted)", fill: "var(--surface)" },
  det: { stroke: "#10b981", fill: "color-mix(in srgb, #10b981 9%, var(--surface))" },
  llm: { stroke: "#f97316", fill: "color-mix(in srgb, #f97316 10%, var(--surface))" },
  store: { stroke: "#0ea5e9", fill: "color-mix(in srgb, #0ea5e9 9%, var(--surface))" },
};
const NODES: { x: number; y: number; kind: NodeKind; n?: string; t: string; d: string }[] = [
  { x: 10, y: 172, kind: "plain", t: "Next.js UI", d: "pickers, streaming answer, trace, sources" },
  { x: 250, y: 172, kind: "plain", t: "FastAPI", d: "POST /search, streams SSE events" },
  { x: 500, y: 20, kind: "store", n: "1", t: "PostgreSQL scope", d: "allowed plays, assets, own recordings" },
  { x: 500, y: 172, kind: "store", n: "2", t: "Qdrant hybrid search", d: "filter: company AND allowed assets" },
  { x: 500, y: 324, kind: "llm", n: "2", t: "Router (Gemini)", d: "scoped | general | out of scope" },
  { x: 770, y: 248, kind: "llm", n: "3", t: "Answer (Gemini)", d: "evidence only, [E#] cites, NO_ANSWER" },
  { x: 770, y: 96, kind: "det", n: "4", t: "Tier by code", d: "grounded, general, no results, refusal" },
];
const EDGES: { d: string; dash?: boolean; delay: number; color: string }[] = [
  { d: "M200,210 L250,210", delay: 0, color: "#10b981" },
  { d: "M440,198 C470,198 470,58 500,58", delay: 0.4, color: "#10b981" },
  { d: "M440,210 L500,210", delay: 0.9, color: "#10b981" },
  { d: "M440,222 C470,222 470,362 500,362", delay: 0.9, color: "#f97316" },
  { d: "M690,210 C730,210 730,278 770,278", delay: 1.5, color: "#0ea5e9" },
  { d: "M690,362 C730,362 730,298 770,298", delay: 1.8, color: "#f97316" },
  { d: "M865,248 L865,172", delay: 2.4, color: "#f97316" },
  { d: "M865,96 C865,24 105,24 105,172", delay: 3, color: "#10b981" },
  { d: "M595,96 L595,172", dash: true, delay: 1.2, color: "#0ea5e9" },
];
const NODE_STAGE: Record<string, StageId | "ui" | "api"> = {
  "Next.js UI": "ui", FastAPI: "api", "PostgreSQL scope": "scope", "Qdrant hybrid search": "retrieve",
  "Router (Gemini)": "route", "Answer (Gemini)": "answer", "Tier by code": "tier",
};
const EDGE_TO: (StageId | "ui" | "api")[] = ["api", "scope", "retrieve", "route", "answer", "answer", "tier", "ui", "retrieve"];
const SAMPLES = ["What is the dosing for Zaloric?", "How do I handle price objections?", "Show me the GridMaster PUE table", "Tell me a joke"];

function ResultPanel({ turn, ms }: { turn?: Turn; ms: Partial<Record<StageId, number>> }) {
  const t = turn?.timings, k = turn?.tokens;
  const rows: { label: string; v?: number; color: string }[] = [
    { label: "Access (Postgres)", v: ms.scope, color: "#10b981" },
    { label: "Router (Gemini)", v: ms.route, color: "#f97316" },
    { label: "Retrieve (Qdrant)", v: ms.retrieve, color: "#0ea5e9" },
    { label: "Answer (Gemini)", v: ms.answer, color: "#f97316" },
  ];
  const max = Math.max(...rows.map((r) => r.v ?? 0), 1);
  const fmt = (v?: number) => (v == null ? "-" : v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${Math.round(v)}ms`);
  const tin = k?.total_input ?? 0, tout = k?.total_output ?? 0, C = 2 * Math.PI * 38;
  const share = tin + tout ? tin / (tin + tout) : 0;
  const tier = turn?.tier ? ({ grounded: ["Grounded answer", "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"], general: ["General sales", "bg-amber-500/15 text-amber-700 dark:text-amber-300"], no_results: ["No results", "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300"], out_of_scope: ["Out of scope", "bg-rose-500/15 text-rose-700 dark:text-rose-300"] } as const)[turn.tier] : null;
  return (
    <div className="card flex min-h-0 flex-col gap-3 overflow-hidden p-4 text-xs">
      <div className="flex items-center justify-between"><p className="text-sm font-semibold">Result</p>
        {tier ? <span className={`rounded-full px-2.5 py-0.5 font-semibold ${tier[1]}`}>{tier[0]}</span> : <span className="text-muted">{turn ? "running…" : "waiting"}</span>}</div>
      {!turn ? <p className="my-auto text-center text-muted">Press Run it to see where the time and tokens go.</p> : (<>
        <div className="space-y-2">
          <p className="font-semibold uppercase tracking-widest text-muted">Time per stage</p>
          {rows.map((r) => (
            <div key={r.label}><div className="flex justify-between"><span className="text-muted">{r.label}</span><span className="tabular-nums">{fmt(r.v)}</span></div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2"><motion.div className="h-full rounded-full" style={{ background: r.color }} initial={false} animate={{ width: r.v ? `${Math.max(4, (r.v / max) * 100)}%` : "0%" }} transition={{ type: "spring", stiffness: 110, damping: 20 }} /></div></div>))}
          <p className="text-right text-muted">Total <span className="font-semibold text-ink">{t?.total_ms ? fmt(t.total_ms) : "…"}</span></p>
        </div>
        <div>
          <p className="mb-2 font-semibold uppercase tracking-widest text-muted">Tokens</p>
          <div className="flex items-center gap-4">
            <svg viewBox="0 0 100 100" className="h-24 w-24 shrink-0 -rotate-90" aria-hidden>
              <circle cx="50" cy="50" r="38" fill="none" stroke="#f97316" strokeWidth="14" opacity={k ? 1 : 0.2} />
              <motion.circle cx="50" cy="50" r="38" fill="none" stroke="#0ea5e9" strokeWidth="14" strokeDasharray={C} initial={false} animate={{ strokeDashoffset: C * (1 - share) }} transition={{ type: "spring", stiffness: 90, damping: 18 }} />
            </svg>
            <div className="space-y-1.5">
              <p className="text-lg font-semibold tabular-nums">{(tin + tout).toLocaleString()}</p>
              <p className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />in {tin.toLocaleString()}</p>
              <p className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-orange-500" />out {tout.toLocaleString()}</p>
            </div>
          </div>
        </div></>)}
    </div>
  );
}

function Architecture() {
  const { turns, ask, busy } = useSearchSession("f3g4-502");   // Belinda, Veldra: a real user, a real request
  const turn = turns[0];
  const flow = flowState(turn);
  const [q, setQ] = useState(SAMPLES[0]);
  const stat = (k: StageId | "ui" | "api"): StageStatus => {
    if (!turn) return "pending";
    if (k === "ui") return turn.status === "done" ? "done" : "pending";
    if (k === "api") return flow.running ? "active" : "done";
    return flow.status[k];
  };
  return (
    <div className="grid h-full grid-rows-[auto_1fr_auto_auto] gap-3">
      <Title kicker="2 · Architecture" title="Ask a question and watch it travel." />
      <div className="grid min-h-0 gap-3 lg:grid-cols-[1fr_270px]">
      <div className="card min-h-0 p-2">
        <svg viewBox="0 0 1000 420" className="h-full w-full" role="img" aria-label="Architecture diagram: UI, FastAPI, Postgres scope, Qdrant search, router and answer LLM calls, tier chosen by code, streamed back to the UI">
          <defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--muted)" /></marker></defs>
          {EDGES.map((e, i) => {
            const to = stat(EDGE_TO[i]);
            const lit = turn && (to === "active" || to === "done");
            return (
              <g key={i} opacity={turn && to === "skipped" ? 0.25 : 1}>
                <path d={e.d} fill="none" stroke={lit ? e.color : "var(--line)"} strokeWidth={lit ? 3.5 : 2.5} strokeDasharray={e.dash ? "5 5" : undefined} markerEnd="url(#arr)" style={{ transition: "stroke 0.4s, stroke-width 0.4s" }} />
                {(!turn || to === "active") && <circle r={turn ? 7 : 5} fill={e.color}><animateMotion dur={turn ? "1.1s" : "3.6s"} begin={turn ? "0s" : `${e.delay}s`} repeatCount="indefinite" path={e.d} /></circle>}
              </g>
            );
          })}
          <text x="480" y="14" textAnchor="middle" className="fill-muted" fontSize="11">server-sent events stream back: trace, tier, token, citations, final</text>
          <text x="603" y="138" fontSize="10" className="fill-muted">allowed ids</text>
          {NODES.map((n) => {
            const st = KIND_STYLE[n.kind], ns = stat(NODE_STAGE[n.t]);
            const dim = turn && (ns === "skipped" || ns === "pending");
            return (
              <g key={n.t} opacity={dim ? 0.4 : 1} style={{ transition: "opacity 0.4s" }}>
                {ns === "active" && <rect x={n.x - 4} y={n.y - 4} width="198" height="84" rx="17" fill="none" stroke={st.stroke} strokeWidth="3" opacity="0.5"><animate attributeName="opacity" values="0.15;0.7;0.15" dur="1s" repeatCount="indefinite" /></rect>}
                <rect x={n.x} y={n.y} width="190" height="76" rx="14" fill={st.fill} stroke={st.stroke} strokeWidth={ns === "active" || ns === "done" ? 3 : 2} />
                {n.n && <><circle cx={n.x + 22} cy={n.y + 22} r="11" fill={st.stroke} /><text x={n.x + 22} y={n.y + 26} textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">{n.n}</text></>}
                <text x={n.x + (n.n ? 42 : 16)} y={n.y + 27} fontSize="14" fontWeight="600" className="fill-ink">{n.t}</text>
                <text x={n.x + 16} y={n.y + 52} fontSize="10.5" className="fill-muted">{n.d}</text>
                {turn && ns === "done" && <><circle cx={n.x + 174} cy={n.y + 18} r="9" fill="#10b981" /><path d={`M${n.x + 169.5},${n.y + 18} l3.5,3.5 l6,-7`} stroke="#fff" strokeWidth="2" fill="none" /></>}
              </g>
            );
          })}
        </svg>
      </div>
      <ResultPanel turn={turn} ms={flow.ms} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); if (!busy && q.trim()) ask(q); }} className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Question to run" className="card min-w-0 flex-1 !rounded-full px-4 py-2 text-sm outline-none focus:!border-accent" />
        <button type="submit" disabled={busy} className="grad inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-sm font-semibold text-white shadow-md disabled:opacity-50"><Sparkles className="h-4 w-4" />{busy ? "Running…" : "Run it"}</button>
        {SAMPLES.slice(1).map((x) => <button type="button" key={x} onClick={() => setQ(x)} className="hidden rounded-full border border-line px-3 py-1.5 text-xs text-muted hover:border-accent hover:text-ink lg:block">{x}</button>)}
      </form>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted">
        {([["det", "deterministic code"], ["store", "data stores"], ["llm", "LLM call"]] as [NodeKind, string][]).map(([k, l]) => (
          <span key={k} className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ background: KIND_STYLE[k].stroke }} />{l}</span>))}
        <span>Press Run it: the real request lights up each stage as the server reports it. Access never depends on the LLM.</span>
      </div>
    </div>
  );
}

/* 3 */
function Security() {
  const bad = quality.findings;
  return (
    <div className="grid h-full content-center gap-4">
      <Title kicker="3 · Data and security" title="Clean at the door. Isolated at every layer." sub={quality.summary} />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-3">
          <div className="card p-3.5">
            <p className="mb-1 text-sm font-semibold">Raw vs loaded</p>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {quality.rawVsLoaded.filter((r) => r.rejected > 0 || ["users", "assets"].includes(r.table)).map((r) => (
                <div key={r.table} className="flex justify-between border-b border-line/60 py-1"><span>{r.table}</span>
                  <span className="tabular-nums text-muted">{r.raw} → {r.loaded}{r.rejected > 0 && <b className="ml-1 text-rose-500">−{r.rejected}</b>}</span></div>))}
            </div>
          </div>
          <div className="card p-4">
            <p className="mb-2 text-sm font-semibold">What we found and quarantined</p>
            <ul className="space-y-1.5 text-xs">{bad.slice(0, 4).map((f) => (
              <li key={f.id} className="flex gap-2"><span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-md bg-rose-500/15 px-1 font-bold text-rose-600 dark:text-rose-300">{f.count}</span><span className="text-muted">{f.what}</span></li>))}</ul>
          </div>
        </div>
        <ol className="card divide-y divide-line">
          {quality.layers.map((l) => (
            <li key={l.layer} className="flex gap-3 p-2.5">
              <span className="grad grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold text-white">{l.layer}</span>
              <div><p className="text-sm font-semibold">{l.name}</p><p className="text-xs text-muted">Stops: {l.stops}</p>
                <p className="text-xs text-rose-600/90 dark:text-rose-300/90">Without it: {l.if_missing}</p></div>
            </li>))}
        </ol>
      </div>
      <p className="flex items-center gap-2 text-xs text-muted"><Lock className="h-3.5 w-3.5 text-accent-fg" />{quality.tests.passed}/{quality.tests.total} permission tests, plus 28 more across retrieval, pipeline and API: 38 pass.</p>
    </div>
  );
}

/* 4 */
function Tiers() {
  const tone: Record<string, string> = { grounded: "border-emerald-500/40 bg-emerald-500/5", general: "border-amber-500/50 bg-amber-500/5", no_results: "border-zinc-400/50 bg-zinc-500/5", out_of_scope: "border-rose-500/40 bg-rose-500/5" };
  const ex: Record<string, string> = { grounded: "“Amproxin achieved a 94 percent eradication rate [1].”", general: "“This response is based on general sales knowledge and is not found in your assigned company materials. …”", no_results: "“No results found. I cannot find any specific information in your assigned materials regarding this query.”", out_of_scope: "“I am a specialized search engine for your assigned Reps materials. I cannot assist with queries outside of your professional scope.”" };
  return (
    <div className="grid h-full content-center gap-5">
      <Title kicker="4 · Three-tier guardrails" title="Every question ends in exactly one tier." sub="Fixed strings come from code, not from the model. Blocked content and missing content give an identical response, so nothing is revealed." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {pipeline.tiers.map((t) => (
          <div key={t.id} className={`card border-2 p-3.5 ${tone[t.id]}`}>
            <p className="font-semibold">{t.label}</p><p className="mt-0.5 text-xs text-muted">{t.when}</p>
            <p className="mt-2 rounded-lg bg-surface/70 p-2 text-[11px] italic leading-snug">{ex[t.id]}</p>
          </div>))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[["Access rules", rules.access], ["Integrity rules", rules.integrity]].map(([name, list]) => (
          <div key={name as string} className="card p-3.5"><p className="mb-1.5 text-sm font-semibold">{name as string}</p>
            <ul className="space-y-1 text-xs text-muted">{(list as { id: string; rule: string }[]).slice(0, 3).map((r) => <li key={r.id}><b className="text-accent-fg">{r.id}</b> {r.rule}</li>)}</ul></div>))}
        <div className="card p-3.5"><p className="mb-1.5 text-sm font-semibold">Why strict</p><p className="text-xs text-muted">{rules.why}</p></div>
      </div>
    </div>
  );
}

/* 5 */
function Demo() {
  return (
    <div className="grid h-full grid-rows-[auto_1fr] gap-4">
      <Title kicker="5 · Live demo" title="The real app, embedded." sub="Pick a company and a person, then try: a course question, “What did my coach say?”, a price-objection question, a product they do not have, and a joke. Open it full size with the button." />
      <div className="card relative overflow-hidden">
        <iframe title="Live search demo" src="/" className="h-full w-full border-0" />
        <a href="/" target="_blank" rel="noreferrer" className="grad absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-white shadow-lg">Open full size <ArrowRight className="h-3.5 w-3.5" /></a>
      </div>
    </div>
  );
}

/* 6 */
function Results() {
  const s = results.latency.stages as Record<string, { median: number; p90: number }>;
  const rows: [string, string][] = [["scope_ms", "Resolve access (Postgres)"], ["retrieval_ms", "Search scoped chunks"], ["router_ms", "Router (LLM)"], ["answer_ms", "Answer (LLM)"], ["total_ms", "Total"]];
  const max = Math.max(...rows.map(([k]) => s[k].p90));
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div className="grid h-full content-center gap-5">
      <Title kicker="6 · Test results and latency" title={<><span className="grad-text">{results.passed}/{results.total}</span> end-to-end cases pass.</>} sub={results.latency.note} />
      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <div className="card space-y-3 p-5">
          <p className="text-sm font-semibold">Per stage: median and p90</p>
          {rows.map(([k, label]) => (
            <div key={k}><div className="flex justify-between text-xs"><span>{label}</span><span className="tabular-nums text-muted">{s[k].median < 1000 ? `${s[k].median}ms` : sec(s[k].median)} · p90 {s[k].p90 < 1000 ? `${s[k].p90}ms` : sec(s[k].p90)}</span></div>
              <div className="relative mt-1 h-2.5 overflow-hidden rounded-full bg-surface-2">
                <motion.div className="absolute inset-y-0 left-0 rounded-full bg-accent/30" initial={{ width: 0 }} animate={{ width: `${Math.max(1.5, (s[k].p90 / max) * 100)}%` }} transition={{ duration: 0.8 }} />
                <motion.div className="grad absolute inset-y-0 left-0 rounded-full" initial={{ width: 0 }} animate={{ width: `${Math.max(1.5, (s[k].median / max) * 100)}%` }} transition={{ duration: 0.8, delay: 0.1 }} />
              </div></div>))}
          <p className="text-xs text-muted">Our code (access plus retrieval) is about 0.4 s. The rest is the free-tier model API.</p>
        </div>
        <div className="card p-5">
          <p className="mb-2 text-sm font-semibold">Cases {hover && <span className="font-normal text-muted">· {hover}</span>}</p>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {results.cases.map((c) => (
              <button key={c.id} onMouseEnter={() => setHover(`${c.id} ${c.user}: ${c.question.slice(0, 54)}… → ${c.tier}`)} onMouseLeave={() => setHover(null)}
                className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-semibold ${c.passed ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/15 text-rose-600"}`}>
                {c.passed ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}{c.id}</button>))}
          </div>
          <div className="mt-4 space-y-1.5 text-xs">
            {Object.entries(results.latency.by_tier as Record<string, { cases: number; total_ms: { median: number } }>).map(([t, v]) => (
              <div key={t} className="flex justify-between border-b border-line/60 py-1"><span>{t.replace("_", " ")} <span className="text-muted">({v.cases} cases)</span></span><span className="tabular-nums">{sec(v.total_ms.median)} median</span></div>))}
          </div>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-5">
        {[
          ["Leak rate", `${evalMetrics.leak_rate.leaks}/${evalMetrics.leak_rate.checked}`, "must be zero", "text-emerald-600 dark:text-emerald-300"],
          ["Citation correctness", `${Math.round((evalMetrics.citation_correctness.rate ?? 0) * 100)}%`, `${evalMetrics.citation_correctness.cases} cases`, "text-emerald-600 dark:text-emerald-300"],
          ["Refusal correctness", `${Math.round((evalMetrics.refusal_correctness.rate ?? 0) * 100)}%`, `${evalMetrics.refusal_correctness.cases} cases`, "text-emerald-600 dark:text-emerald-300"],
          ["Latency p50 / p95", `${sec(evalMetrics.latency_ms.p50 ?? 0)} / ${sec(evalMetrics.latency_ms.p95 ?? 0)}`, "per question", "text-sky-600 dark:text-sky-300"],
          ["Tokens", `${evalMetrics.tokens.avg_per_question.toLocaleString()}`, "avg per question", "text-orange-600 dark:text-orange-300"],
        ].map(([l, v, d, c]) => (
          <div key={l} className="card p-3 text-center"><p className={`text-lg font-semibold tabular-nums ${c}`}>{v}</p><p className="text-xs font-medium">{l}</p><p className="text-[11px] text-muted">{d}</p></div>))}
      </div>
    </div>
  );
}

/* 7 */
function Next() {
  const prod = ["Real auth: user id from a verified token, never the request body", "Postgres row-level security as a second wall", "Secrets manager, rate limits, per-tenant quotas", "Async ingestion queue and a review UI for quarantined rows", "Tracing, stage dashboards and an audit log of what was shown", "Evals in CI that fail the build on any leak", "Per-tenant collections or keys for stricter isolation", "Paid or self-hosted models for stable latency"];
  return (
    <div className="grid h-full content-center gap-5">
      <Title kicker="7 · Production and next steps" title="What I would change, what I learned, what is not built." />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5"><p className="mb-2 flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-accent-fg" />Production changes</p>
          <ul className="space-y-1.5 text-xs text-muted">{prod.map((p) => <li key={p} className="flex gap-2"><Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />{p}</li>)}</ul></div>
        <div className="card p-5"><p className="mb-2 font-semibold">Lessons from measuring</p>
          <ul className="space-y-2.5 text-xs">{pipeline.lessons.map((l) => <li key={l.title}><p className="font-semibold">{l.title}</p><p className="text-muted">{l.fix}</p></li>)}</ul></div>
        <div className="card p-5"><p className="mb-2 font-semibold">Known limits</p>
          <ul className="space-y-1.5 text-xs text-muted">{pipeline.limits.map((l) => <li key={l} className="flex gap-2"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />{l}</li>)}</ul>
          <p className="mb-1 mt-4 font-semibold">Bonus (approach in README)</p>
          <div className="flex flex-wrap gap-1.5">{["Recommendations", "Rich citations", "Feedback loop", "Prompt refinement", "Eval metrics"].map((b) => <Pill key={b}>{b}</Pill>)}</div></div>
      </div>
    </div>
  );
}

export const SLIDES: { id: string; label: string; node: ReactNode }[] = [
  { id: "task", label: "Task", node: <Task /> },
  { id: "architecture", label: "Architecture", node: <Architecture /> },
  { id: "security", label: "Security", node: <Security /> },
  { id: "tiers", label: "Guardrails", node: <Tiers /> },
  { id: "demo", label: "Live demo", node: <Demo /> },
  { id: "results", label: "Results", node: <Results /> },
  { id: "next", label: "Next", node: <Next /> },
];
