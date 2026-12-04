"use client";
import { useEffect, useState } from "react";
import { Ban, Building2, Lightbulb, ListChecks, Lock, SearchX, ShieldCheck, Sparkles, UserRound, type LucideIcon } from "lucide-react";
import { CompanyCard } from "@/components/cards";
import { ErrorNote, Header, Rise, Skeleton, ThemeScope } from "@/components/ui";
import { API, getJson, type Company } from "@/lib/api";

const OUTCOMES: { icon: LucideIcon; tone: string; title: string; text: string }[] = [
  { icon: ShieldCheck, tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300", title: "Answer", text: "Found in your assigned training or your own recordings, cited to the page or timestamp." },
  { icon: Lightbulb, tone: "bg-amber-500/10 text-amber-600 dark:text-amber-300", title: "General sales", text: "A generic technique, always labelled as not from your company materials." },
  { icon: SearchX, tone: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-300", title: "No results", text: "Nothing in your scope. It never guesses and never reveals what you cannot see." },
  { icon: Ban, tone: "bg-rose-500/10 text-rose-600 dark:text-rose-300", title: "Out of scope", text: "Not about your sales work. Politely refused." },
];
const STEPS = [
  { icon: Building2, t: "Pick a company", d: "Each company is walled off from the others." },
  { icon: UserRound, t: "Pick a person", d: "See exactly which courses and recordings they can reach." },
  { icon: Sparkles, t: "Ask anything", d: "Watch it think, then answer with sources." },
];

export default function Home() {
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { getJson<Company[]>("/companies").then(setCompanies).catch(() => setFailed(true)); }, []);
  const people = companies?.reduce((n, c) => n + c.active_users, 0);
  return (
    <ThemeScope>
      <Header />
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-14">
        <Rise className="mx-auto max-w-3xl text-center">
          <span className="glass inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs font-medium text-muted"><Lock className="h-3 w-3 text-accent-fg" />Secure · Multi-tenant · Grounded</span>
          <h1 className="mt-6 text-balance text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">Search your training. <span className="grad-text">Only what you were assigned.</span></h1>
          <p className="mx-auto mt-5 max-w-xl text-pretty text-muted sm:text-lg">A search engine for sales reps. Every answer comes from your own courses, recordings and coach feedback, with the page or timestamp to prove it.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {[[companies?.length ?? 5, "companies"], [people ?? 218, "active people"], ["4", "answer types"]].map(([n, l]) => (
              <div key={String(l)} className="card px-5 py-2.5 text-center"><p className="grad-text text-xl font-semibold">{n}</p><p className="text-xs text-muted">{l}</p></div>))}
          </div>
        </Rise>

        <h2 className="mb-4 mt-16 text-xs font-semibold uppercase tracking-widest text-muted">1 · Choose a company</h2>
        {failed ? <ErrorNote title="Cannot reach the search service" hint={`Expected at ${API}`} /> : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {companies ? companies.map((c, i) => <CompanyCard key={c.id} company={c} i={i} />) : Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}
          </div>)}

        <h2 className="mb-4 mt-20 text-xs font-semibold uppercase tracking-widest text-muted">How it works</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <Rise key={s.t} i={i}><div className="card flex gap-4 p-5">
              <span className="grad grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white shadow-md shadow-accent/30"><s.icon className="h-5 w-5" /></span>
              <div><p className="font-semibold">{i + 1}. {s.t}</p><p className="mt-0.5 text-sm text-muted">{s.d}</p></div>
            </div></Rise>))}
        </div>

        <h2 className="mb-4 mt-16 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted"><ListChecks className="h-3.5 w-3.5" />Four ways an answer can end</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {OUTCOMES.map((o, i) => (
            <Rise key={o.title} i={i}><div className="card h-full p-5">
              <span className={`grid h-10 w-10 place-items-center rounded-xl ${o.tone}`}><o.icon className="h-5 w-5" /></span>
              <p className="mt-4 font-semibold">{o.title}</p><p className="mt-1 text-sm text-muted">{o.text}</p>
            </div></Rise>))}
        </div>
      </main>
    </ThemeScope>
  );
}
