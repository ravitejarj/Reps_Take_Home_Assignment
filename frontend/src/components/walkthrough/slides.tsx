"use client";
import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Ban, Brain, Check, Database, Globe, Layers, Lightbulb, Lock, SearchX, Server, ShieldCheck, Sparkles, X } from "lucide-react";
import rules from "@/lib/rules.json";
import model from "@/lib/data-model.json";
import quality from "@/lib/data-quality.json";
import pipeline from "@/lib/pipeline.json";
import results from "@/lib/test-results.json";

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
function Architecture() {
  const box = (I: typeof Server, t: string, d: string, tone: string) => (
    <div className="card flex items-start gap-3 p-4"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white ${tone}`}><I className="h-5 w-5" /></span>
      <div><p className="font-semibold">{t}</p><p className="text-xs text-muted">{d}</p></div></div>
  );
  return (
    <div className="grid h-full content-center gap-6">
      <Title kicker="2 · Architecture" title="Router pattern. The database decides access, the LLM only phrases."
        sub={pipeline.principle} />
      <div className="grid gap-3 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-3">
          {box(Globe, "Next.js UI", "Company then user picker, streaming answer, thought trace, source cards", "bg-linear-to-br from-indigo-500 to-fuchsia-500")}
          {box(Server, "FastAPI + SSE", "trace, tier, token, citations, final events", "bg-linear-to-br from-teal-600 to-cyan-400")}
          {box(Database, "PostgreSQL", "Source of truth for who may see what. Composite FKs, quarantine table", "bg-linear-to-br from-sky-600 to-blue-400")}
          {box(Layers, "Qdrant", "Vectors with a mandatory filter: company AND allowed assets", "bg-linear-to-br from-rose-600 to-orange-400")}
          {box(Brain, "Gemini", "Embeddings, router, streamed answer (swappable by env)", "bg-linear-to-br from-violet-600 to-purple-400")}
        </div>
        <ol className="card divide-y divide-line">
          {pipeline.flow.map((s, i) => (
            <li key={s.id} className="flex gap-3 p-3.5">
              <span className="grad grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold text-white">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">{s.name}
                  <Pill tone={s.deterministic ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/15 text-amber-700 dark:text-amber-300"}>{s.deterministic ? "deterministic" : "LLM"}</Pill>
                  <span className="text-xs font-normal text-muted">{s.by} · {s.ms} ms</span></p>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted">{s.what}</p>
              </div>
            </li>))}
        </ol>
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
