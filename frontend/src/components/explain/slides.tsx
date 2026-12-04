"use client";
import type { ReactNode } from "react";
import { Check, FileCode2, MessageSquareQuote, X } from "lucide-react";
import type { Slide } from "@/components/pager";

type Kind = "det" | "llm" | "store" | "ui";
const KIND: Record<Kind, { label: string; chip: string }> = {
  det: { label: "Deterministic code", chip: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  llm: { label: "LLM", chip: "bg-orange-500/15 text-orange-700 dark:text-orange-300" },
  store: { label: "Data store", chip: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  ui: { label: "User interface", chip: "bg-violet-500/15 text-violet-700 dark:text-violet-300" },
};
const Chip = ({ kind }: { kind: Kind }) => <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${KIND[kind].chip}`}>{KIND[kind].label}</span>;

function Say({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-3 rounded-2xl border border-accent/30 bg-accent/10 p-3.5">
      <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0 text-accent-fg" />
      <p className="text-sm leading-snug"><span className="mr-1.5 text-[11px] font-bold uppercase tracking-widest text-accent-fg">Say this</span>{children}</p>
    </div>
  );
}
function Files({ files }: { files: string[] }) {
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
      <FileCode2 className="h-3.5 w-3.5" />{files.map((f) => <code key={f} className="rounded bg-surface-2 px-1.5 py-0.5">{f}</code>)}
    </p>
  );
}
function Steps({ steps }: { steps: [string, string][] }) {
  return (
    <ol className="card divide-y divide-line">
      {steps.map(([t, d], i) => (
        <li key={t} className="flex gap-3 p-2.5">
          <span className="grad grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white">{i + 1}</span>
          <div className="min-w-0"><p className="text-[13px] font-semibold leading-tight">{t}</p><p className="text-xs leading-snug text-muted">{d}</p></div>
        </li>))}
    </ol>
  );
}
function Panel({ title, items, tone }: { title: string; items: string[]; tone: "why" | "no" | "warn" }) {
  const icon = tone === "why" ? <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" /> : tone === "no" ? <X className="mt-0.5 h-3 w-3 shrink-0 text-rose-500" /> : <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />;
  return (
    <div className="card p-3.5">
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-widest text-muted">{title}</p>
      <ul className="space-y-1.5 text-xs leading-snug">{items.map((x) => <li key={x} className="flex gap-2">{icon}<span>{x}</span></li>)}</ul>
    </div>
  );
}

interface LayerProps { n: number; kicker: string; title: string; kind: Kind; say: string; steps: [string, string][]; why: string[]; no?: string[]; warn?: string[]; files: string[] }
function Layer(p: LayerProps) {
  return (
    <div className="grid h-full grid-rows-[auto_auto_1fr_auto] gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-accent-fg">{p.n} · {p.kicker}</p><h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{p.title}</h2></div>
        <Chip kind={p.kind} />
      </div>
      <Say>{p.say}</Say>
      <div className="grid min-h-0 gap-3 lg:grid-cols-[1.25fr_1fr]">
        <Steps steps={p.steps} />
        <div className="grid content-start gap-3">
          <Panel title="Why this way" items={p.why} tone="why" />
          {p.no && <Panel title="Rejected" items={p.no} tone="no" />}
          {p.warn && <Panel title="Be honest about" items={p.warn} tone="warn" />}
        </div>
      </div>
      <Files files={p.files} />
    </div>
  );
}

/* 1: big picture */
function Overview() {
  const journey: [string, string, Kind][] = [
    ["You ask", "Pick Veldra, then Belinda. Type: “What is the dosing for Zaloric?”", "ui"],
    ["API opens a stream", "POST /search. FastAPI checks the user exists and starts sending events.", "det"],
    ["Postgres: what may she see?", "Active user, assigned plays, their assets, her own recordings. Result: a list of allowed ids.", "store"],
    ["Router and search, in parallel", "LLM labels the question. Qdrant searches only inside the allowed ids (meaning plus keywords).", "llm"],
    ["Answer from evidence", "LLM reads only the 6 passages, cites [E1], or says NO_ANSWER.", "llm"],
    ["Code picks the tier", "Grounded, general, no results or out of scope. Tokens, citations and timings stream back.", "det"],
  ];
  return (
    <div className="grid h-full grid-rows-[auto_auto_1fr_auto] gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-widest text-accent-fg">1 · The big picture</p>
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">One question, six hops. <span className="grad-text">Access is decided before any LLM sees text.</span></h2></div>
      <Say>It is a search engine for sales reps, not a chatbot. The database decides what each person may see, the vector search is restricted to that, and the LLM only phrases an answer from passages it was handed. If the evidence is not there, it says so.</Say>
      <ol className="grid min-h-0 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {journey.map(([t, d, k], i) => (
          <li key={t} className="card flex flex-col gap-1.5 p-3">
            <div className="flex items-center gap-2"><span className="grad grid h-6 w-6 place-items-center rounded-full text-[11px] font-semibold text-white">{i + 1}</span><Chip kind={k} /></div>
            <p className="text-[13px] font-semibold leading-tight">{t}</p><p className="text-xs leading-snug text-muted">{d}</p>
          </li>))}
      </ol>
      <p className="text-xs text-muted">Result for the example: “High (50mg-100mg)”, cited to zaloric_moa.pdf page 1, Table 3. Runs as 5 containers: frontend (Node.js), api (Python), postgres, qdrant, prometheus.</p>
    </div>
  );
}

/* 7: checks ledger */
const CHECKS: [string, string, Kind, string][] = [
  ["Validate every row at load; bad rows go to rejected_rows with a reason", "scripts/load_data.py", "det", "Broken references, cross-company rows becoming searchable"],
  ["Composite foreign keys (id, company_id)", "backend/app/db/schema.sql", "det", "Any cross-company link, even if someone bypasses the loader"],
  ["User exists and is active; plays active; company re-checked at every hop", "backend/app/db/permissions.py", "det", "Ghost and inactive users, cross-company items"],
  ["Scope recomputed on every request, nothing cached or taken from the request", "pipeline/search.py, api/routes.py", "det", "Stale access after an assignment is revoked"],
  ["Qdrant filter: company AND allowed assets, applied before scoring", "backend/app/retrieval/store.py", "store", "Out-of-scope chunks ever being scored or ranked"],
  ["File and transcript endpoints re-check scope; identical 404", "api/routes.py, api/extras.py", "det", "Guessing asset ids; revealing what exists elsewhere"],
  ["Router judges meaning, not keywords; question is data, not instructions", "backend/app/llm/prompts.py", "llm", "Off-topic, leetspeak, “ignore previous instructions”"],
  ["Answer: evidence only, [E#] citations, NO_ANSWER gate, temperature 0", "prompts.py, SentinelGate", "llm", "Hallucination and made-up facts"],
  ["Fixed strings and the tier come from code, not the model", "core/messages.py, pipeline/search.py", "det", "The model rewording a refusal or the disclaimer"],
  ["Eval suite checks forbidden text and citations on every run", "evals/run_cases.py", "det", "Regressions that leak or mis-cite"],
];
function Ledger() {
  return (
    <div className="grid h-full grid-rows-[auto_auto_1fr] gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2"><div><p className="text-xs font-semibold uppercase tracking-widest text-accent-fg">7 · Every check, in order</p>
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Ten checks. Most are plain code.</h2></div></div>
      <Say>The LLM is the weakest wall, so it is never the only one. Eight of ten checks are deterministic: database constraints, SQL, a vector filter, and code. The prompt rules are the last layer, not the first.</Say>
      <div className="card min-h-0 overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-surface-2 text-[11px] uppercase tracking-wider text-muted"><tr><th className="w-8 p-2">#</th><th className="p-2">Check</th><th className="hidden p-2 md:table-cell">Where</th><th className="p-2">Kind</th><th className="hidden p-2 lg:table-cell">Stops</th></tr></thead>
          <tbody className="divide-y divide-line">
            {CHECKS.map(([c, w, k, s], i) => (
              <tr key={c}><td className="p-2 font-semibold text-accent-fg">{i + 1}</td><td className="p-2 leading-snug">{c}</td>
                <td className="hidden p-2 md:table-cell"><code className="text-[11px] text-muted">{w}</code></td><td className="p-2"><Chip kind={k} /></td>
                <td className="hidden p-2 text-muted lg:table-cell">{s}</td></tr>))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* 9: Q and A */
const QA: [string, string][] = [
  ["Why not tell the LLM to only use this user's documents?", "A prompt is not a security boundary. Access is SQL plus a vector filter, so out-of-scope text never reaches the model."],
  ["What if search returns something irrelevant?", "Retrieval always returns something. The answer step may reply NO_ANSWER, and code turns that into the No results tier."],
  ["How do you stop hallucination?", "Evidence-only prompt, citations required, temperature 0, NO_ANSWER gate, fixed refusal strings, and evals that check forbidden text."],
  ["How do you handle typos and evasion?", "Fuzzy keyword search next to embeddings, and an LLM router that judges meaning. “t3ll me a j0ke” is out of scope."],
  ["Why SSE and not websockets?", "Data flows one way, server to browser. SSE is simpler, works over plain HTTP, and fetch can read it (EventSource cannot POST)."],
  ["Why Postgres and Qdrant, not one database?", "Access is relational (joins, constraints). Similarity search needs a vector index with payload filters. Each does what it is best at."],
  ["What broke along the way?", "The answer model refused valid questions at minimal thinking (fixed with low). A 2.5 s delay was Windows resolving localhost to IPv6."],
  ["What did the AI do and what did you do?", "The AI drafted code. I decided the architecture, the quarantine approach, the tiers, the model settings from measurements, and I checked every step."],
];
function QAPage() {
  return (
    <div className="grid h-full grid-rows-[auto_1fr] gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-widest text-accent-fg">9 · If they ask</p><h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Questions you will likely get.</h2></div>
      <div className="grid min-h-0 gap-2.5 md:grid-cols-2">
        {QA.map(([q, a]) => (
          <div key={q} className="card p-3"><p className="text-[13px] font-semibold leading-tight">{q}</p><p className="mt-1 text-xs leading-snug text-muted">{a}</p></div>))}
      </div>
    </div>
  );
}

/* 10: production, limits, map */
function Wrap() {
  const prod = ["Real auth: user id from a verified token, never the request body", "Postgres row-level security as a second wall", "Secrets manager, rate limits, per-tenant quotas", "Async ingestion queue and a review screen for quarantined rows", "Tracing, dashboards and an audit log of what was shown", "Evals in CI that fail the build on any leak", "Per-tenant collections or keys for stricter isolation"];
  const limits = ["No authentication: the user id comes from the picker, as the brief specifies", "No memory between questions; each search is independent", "Aggregate questions (average score) are not supported", "Latency depends on the free-tier Gemini API (0.6 to 16 s per call)", "Citation metric covers 2 eval cases and the leak metric 4: a larger set is needed", "No video files in the data, so a transcript viewer replaces a video player", "Case 4.3 has no description in the PDF; evasion tests are my interpretation"];
  const map: [string, string][] = [["frontend/src", "Next.js UI: pages, components, hooks, lib"], ["backend/app/api", "FastAPI routes, SSE, extras"], ["backend/app/db", "schema.sql and permissions.py"], ["backend/app/retrieval", "Qdrant store and hybrid search"], ["backend/app/llm", "Gemini client and prompts"], ["backend/app/pipeline", "search.py: the whole flow"], ["scripts, evals, ops", "load, index, tests, Prometheus config"], ["docs", "decisions and interview notes"]];
  return (
    <div className="grid h-full grid-rows-[auto_1fr] gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-widest text-accent-fg">10 · Wrap-up</p><h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Production changes, honest limits, and where the code lives.</h2></div>
      <div className="grid min-h-0 gap-3 lg:grid-cols-3">
        <Panel title="What I would change for production" items={prod} tone="why" />
        <Panel title="Limits to state up front" items={limits} tone="warn" />
        <div className="card p-3.5"><p className="mb-1.5 text-xs font-semibold uppercase tracking-widest text-muted">Where the code lives</p>
          <ul className="space-y-1.5 text-xs">{map.map(([f, d]) => <li key={f}><code className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px]">{f}</code> <span className="text-muted">{d}</span></li>)}</ul></div>
      </div>
    </div>
  );
}

export const SLIDES: Slide[] = [
  { id: "big", label: "Big picture", node: <Overview /> },
  { id: "ui", label: "UI", node: <Layer n={2} kicker="Frontend · Next.js on Node.js" title="The UI shows what the API allows. It decides nothing." kind="ui"
      say="The interface is Next.js with React and TypeScript, served by Node.js. It streams the answer as it arrives and shows exactly where the question is in the pipeline. It cannot widen access: it only renders what the API returns."
      steps={[["Company, then person", "GET /companies and /companies/{id}/users. People with nothing assigned are flagged: every search returns no results."], ["Access panel and example questions", "GET /users/{id}/profile and /suggestions, built from the same scope the search uses."], ["Streaming client", "fetch POST plus a small SSE parser (stream.ts). EventSource cannot POST."], ["State machine", "applyEvent turns each event (trace, tier, token, citations, final) into state in useSearchSession."], ["What you see", "Flow bar, thought trace, typewriter answer, [E#] chips, source cards, transcript drawer, thumbs, Keep learning, session panel."], ["Theme", "One accent color per company through data-company CSS variables. Light and dark."]]}
      why={["Next.js 16, React, TypeScript, Tailwind 4, Framer Motion", "Production image runs node server.js (standalone build)", "The browser calls the API directly, so the API URL is baked in at build time", "FlowTracker reads real events, not timers"]}
      no={["EventSource (GET only)", "Polling or websockets (one-way SSE is enough)", "A chat-bubble layout: this is a search engine"]}
      files={["frontend/src/lib/stream.ts", "hooks/useSearchSession.ts", "lib/flow.ts", "components/answer.tsx"]} /> },
  { id: "api", label: "API", node: <Layer n={3} kicker="Backend · FastAPI" title="One streaming endpoint, and every file route re-checks scope." kind="det"
      say="The API is FastAPI. Search is one POST that returns a stream of events. Every endpoint that returns user content works out access from the database for that user id on every call."
      steps={[["POST /search", "Rejects unknown or inactive users with 404, then returns a StreamingResponse of server-sent events."], ["Event types", "trace, tier, token, citations, final (with timings and tokens), error."], ["Citations are enriched", "thumbnail_url and file_url (#page=N) are added only for assets inside the user's scope."], ["Files, thumbnails, transcripts", "Scope re-checked each time. Missing and forbidden give the identical 404."], ["Errors", "The stream ends with a generic message. No internals are leaked."], ["Extras", "/metrics (Prometheus), /feedback, /users/{id}/recommendations."]]}
      why={["FastAPI: async and native streaming", "Pydantic validates input (question 1 to 500 characters)", "CORS limited to the frontend origin", "Identical 404 means nobody can probe what exists"]}
      no={["GraphQL (nothing to query flexibly)", "Websockets (no client-to-server stream needed)"]}
      warn={["No authentication, as the brief specifies. In production the user id comes from a verified token."]}
      files={["backend/app/api/routes.py", "api/extras.py", "app/main.py", "docs/09-api.md"]} /> },
  { id: "rules", label: "Postgres rules", node: <Layer n={4} kicker="Deterministic rules · PostgreSQL" title="Who may see what is a SQL question, not an AI question." kind="store"
      say="Before any LLM runs, get_allowed_scope turns the user id into a fixed list of allowed ids. It re-checks the company at every step and runs on every request, so revoking an assignment takes effect immediately."
      steps={[["Does the user exist and is_active?", "No: no scope, search is refused."], ["Company comes from the database", "Never from the request."], ["Plays", "Assigned to the user AND play active AND play company = user company AND assignment company = user company."], ["Knowledge assets", "Watch reps of those plays, only if the asset is in the same company."], ["Own recordings", "Only this user's submissions, their transcripts and their coach feedback. Peers' recordings are never included."], ["Scope = frozen set of ids", "Handed to the Qdrant filter. Nothing is cached."]]}
      why={["Composite foreign keys (id, company_id): a cross-company link cannot exist", "Loader validates first. 94 assignments in, 76 live, 18 quarantined; 42 submissions in, 38 live; 42 feedback in, 38 live", "Quarantine, not silent delete: rejected_rows keeps the reason", "Found: 11 assignments to missing plays, a ghost user (j0i9-305), 3 submissions to a missing rep, 6 Sentivue users on Hexaloom plays"]}
      no={["Load everything, block later (bad data would be searchable)", "Trust the loader alone (so checks repeat at every hop)"]}
      files={["backend/app/db/permissions.py", "db/schema.sql", "scripts/load_data.py", "docs/03-data.md"]} /> },
  { id: "vector", label: "Vector search", node: <Layer n={5} kicker="Retrieval · Qdrant and embeddings" title="Search runs only inside the allowed ids." kind="store"
      say="Documents are chunked, embedded once, and stored with their company and asset id. At question time the filter is applied inside Qdrant before similarity is scored, so out-of-scope text is never even a candidate."
      steps={[["Chunk by file type", "PDF pages and tables, transcript segments with timestamps, text, image captions, one chunk per coach feedback row."], ["Embed", "title + citation label + text with gemini-embedding-001: 3072 dimensions, cosine. Separate document and query task types."], ["Index only reachable assets", "237 chunks. 4 assets that belong only to quarantined rows are skipped. Stable ids make re-indexing safe."], ["Filter first", "company_id = X AND asset_id IN allowed, built from Postgres."], ["Hybrid search", "Vector plus fuzzy keyword (difflib and IDF) merged by Reciprocal Rank Fusion. Catches typos and product names."], ["Brand tags", "12 brands. A brand named in the question ranks first. Shared ingredients (Lydrenex, Vorex) trigger a label-each-brand hint."]]}
      why={["Filter before scoring: no leakage through ranking", "RRF merges two score scales without tuning", "Chunk text carries title and label so a bare number keeps its context"]}
      no={["Filter after search", "One collection per tenant (heavy for 5 tenants)", "LLM typo correction (extra latency, new failure mode)", "pgvector (workable, but the brief names Qdrant)"]}
      warn={["In the typo test the right chunk ranks second, not first. The top 6 go to the answer step, so the answer is still right."]}
      files={["backend/app/retrieval/store.py", "retrieval/hybrid.py", "ingestion/chunkers.py", "ingestion/brands.json"]} /> },
  { id: "llm", label: "LLM", node: <Layer n={6} kicker="Generation · Gemini" title="Two small calls. Neither one decides access." kind="llm"
      say="The LLM does two jobs: a router call that labels the question, and one streamed answer that may only use the passages it was given. If they do not contain the fact, it must say NO_ANSWER, and code turns that into No results."
      steps={[["Router", "Schema-constrained JSON {intent, reason}. Minimal thinking, temperature 0. Unsure means scoped_search. If the router fails, it defaults to scoped_search, still filtered."], ["Out of scope", "Fixed refusal text from code. No evidence is shown to anyone."], ["Answer", "One streamed call. Rules: evidence only, [E#] after each claim, attribute figures to the right brand, “You said” and “Your coach noted”, state the time for “when” questions, at most 4 sentences."], ["NO_ANSWER gate", "SentinelGate holds the first characters of the stream. If it is NO_ANSWER, the user never sees it."], ["General sales", "Only if the router says general and nothing grounded. The exact disclaimer comes first. The prompt forbids company facts."], ["Tokens", "Gemini's own usage counts, recorded per call (router and answer)."]]}
      why={["Answer thinking is low: at minimal it refused valid questions (“cooling costs” vs “cooling energy costs”)", "Temperature 0 for repeatable answers", "Fallback model on 429 or 503", "Swappable by environment variables"]}
      no={["An agent with tools (more calls, no extra safety)", "Fine-tuning (no need; the evidence does the work)", "Keyword intent rules (fail on evasion)"]}
      warn={["The prompt is the weakest wall, so the checks before it matter more."]}
      files={["backend/app/llm/prompts.py", "llm/gemini.py", "pipeline/search.py", "core/messages.py"]} /> },
  { id: "checks", label: "All checks", node: <Ledger /> },
  { id: "tests", label: "Tests", node: <Layer n={8} kicker="Quality · tests, evals and metrics" title="Proof it works, and numbers you can quote." kind="det"
      say="There are 48 automated tests plus 18 end-to-end cases that mirror the brief. The cases check the tier, the answer text, the citations and forbidden text. Every run saves metrics, and Prometheus exposes live ones."
      steps={[["48 tests", "Permissions (10), retrieval logic, pipeline logic, API and extras. Run with pytest."], ["18 end-to-end cases", "Real pipeline, real Gemini: scoped answers, brand isolation, cross-company probes, typos, evasion, general sales, out of scope. 18 of 18 pass."], ["Quality metrics per run", "Routing precision and recall, citation correctness, leak rate (0), refusal correctness (100%), p50 6.2 s, p95 10.5 s, about 1,400 tokens per question."], ["Compare prompt versions", "run_cases.py --label v2, then compare_runs.py v1 v2."], ["Prometheus", "/metrics scraped by the prometheus service: searches by tier, stage latency, tokens, feedback."], ["Feedback loop", "Thumbs-down answers become draft eval cases for human review."]]}
      why={["Our own steps take about 0.4 s; the model API is the variable part", "Labels are fixed sets, never user ids or query text"]}
      warn={["Citation correctness is measured on 2 cases and the leak rate on 4: more cases are needed", "Latency varies 0.6 to 16 s per call on the free tier"]}
      files={["backend/tests/", "evals/run_cases.py", "evals/metrics.json", "ops/prometheus.yml"]} /> },
  { id: "qa", label: "Q and A", node: <QAPage /> },
  { id: "wrap", label: "Wrap-up", node: <Wrap /> },
];
