"use client";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { ArrowUp, Sparkles } from "lucide-react";
import { AccessPanel, Suggestions } from "@/components/access";
import { TurnView } from "@/components/answer";
import { SessionSummary } from "@/components/summary";
import { TranscriptDrawer } from "@/components/extras";
import { ErrorNote, Header, ThemeScope } from "@/components/ui";
import { getJson, type Citation, type Profile, type Suggestion } from "@/lib/api";
import { useSearchSession } from "@/hooks/useSearchSession";
import { themeOf } from "@/lib/themes";

export default function SearchPage() {
  const { userId } = useParams<{ userId: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sugg, setSugg] = useState<Suggestion[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Citation | null>(null);
  const { turns, ask, clear, busy } = useSearchSession(userId);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getJson<Profile>(`/users/${userId}/profile`).then(setProfile).catch(() => setFailed(true));
    getJson<Suggestion[]>(`/users/${userId}/suggestions`).then(setSugg).catch(() => setSugg([]));
  }, [userId]);
  useEffect(() => { input.current?.focus(); }, []);

  const submit = (text: string) => { if (!text.trim() || busy) return; ask(text); setQ(""); };
  const crumbs = [{ label: "Companies", href: "/" }, ...(profile ? [{ label: themeOf(profile.company.id).short, href: `/company/${profile.company.id}` }, { label: profile.display_name }] : [])];

  return (
    <ThemeScope companyId={profile?.company.id}>
      <Header crumbs={crumbs} right={turns.length > 0 ? <button onClick={clear} className="mr-1 rounded-md px-2.5 py-1.5 text-xs text-muted transition hover:bg-surface-2 hover:text-ink">Clear</button> : null} />
      <main className="mx-auto grid max-w-[88rem] gap-8 px-5 pb-24 pt-8 lg:grid-cols-[300px_1fr] xl:grid-cols-[300px_1fr_290px]">
        <div className="lg:sticky lg:top-24 lg:self-start">{failed ? <ErrorNote title="Cannot load this person" hint="Is the API running?" /> : <AccessPanel profile={profile} />}</div>
        <section className="min-w-0 space-y-8">
          <form onSubmit={(e) => { e.preventDefault(); submit(q); }}
            className="card flex items-center gap-2 !rounded-3xl p-2 pl-4 transition focus-within:border-accent focus-within:shadow-lg focus-within:shadow-accent/20">
            <Sparkles className="h-5 w-5 shrink-0 text-accent-fg" aria-hidden />
            <label className="sr-only" htmlFor="q">Search your training</label>
            <input id="q" ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about your training, recordings or coach feedback"
              className="h-12 min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted" />
            <motion.button type="submit" disabled={!q.trim() || busy} aria-label="Search" whileTap={{ scale: 0.92 }} animate={{ opacity: q.trim() && !busy ? 1 : 0.35 }}
              className="grid h-11 w-11 place-items-center rounded-2xl grad text-white shadow-md shadow-accent/30"><ArrowUp className="h-4 w-4" /></motion.button>
          </form>
          <Suggestions items={sugg} onPick={submit} disabled={busy} />
          <LayoutGroup>
            <div className="space-y-12">
              <AnimatePresence initial={false}>{turns.map((t) => <TurnView key={t.id} turn={t} userId={userId} onTranscript={setOpen} />)}</AnimatePresence>
            </div>
          </LayoutGroup>
          {turns.length === 0 && <p className="pt-6 text-sm text-muted">Answers appear here with the exact page or timestamp they came from.</p>}
        </section>
        <div className="lg:col-span-2 xl:col-span-1 xl:sticky xl:top-24 xl:self-start"><SessionSummary turns={turns} /></div>
      </main>
      <TranscriptDrawer userId={userId} cite={open} onClose={() => setOpen(null)} />
    </ThemeScope>
  );
}
