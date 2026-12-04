"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ThemeScope, ThemeToggle } from "@/components/ui";

export interface Slide { id: string; label: string; node: ReactNode }

/** Horizontal pages with Back/Next, arrow keys and no page scroll. Shared by the walkthrough and explain mode. */
export function Pager({ title, slides, other }: { title: string; slides: Slide[]; other: { href: string; label: string } }) {
  const [[i, dir], setPage] = useState<[number, number]>([0, 1]);
  const go = useCallback((n: number) => setPage(([cur]) => (n < 0 || n >= slides.length ? [cur, 1] : [n, n > cur ? 1 : -1])), [slides.length]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "ArrowRight") go(i + 1); if (e.key === "ArrowLeft") go(i - 1); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [i, go]);

  return (
    <ThemeScope>
      <div className="flex h-screen flex-col overflow-hidden">
        <header className="glass flex h-14 shrink-0 items-center gap-4 border-b border-line/70 px-5">
          <Link href="/" className="flex items-center gap-2 text-sm font-semibold"><span className="grad h-5 w-5 rounded-md" />Reps Search <span className="font-normal text-muted">· {title}</span></Link>
          <nav className="mx-auto hidden gap-1 lg:flex" aria-label="Pages">
            {slides.map((s, n) => (
              <button key={s.id} onClick={() => go(n)} aria-current={n === i}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${n === i ? "grad text-white shadow" : "text-muted hover:text-ink"}`}>{n + 1} {s.label}</button>))}
          </nav>
          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <Link href={other.href} className="rounded-full border border-line px-3 py-1 text-xs font-medium text-muted hover:border-accent hover:text-ink">{other.label}</Link>
            <ThemeToggle />
          </div>
        </header>
        <main className="relative mx-auto min-h-0 w-full max-w-6xl flex-1 overflow-hidden px-5 py-5">
          <AnimatePresence mode="popLayout" custom={dir} initial={false}>
            <motion.section key={i} custom={dir} className="absolute inset-x-5 inset-y-5"
              variants={{ enter: (d: number) => ({ x: d * 80, opacity: 0 }), center: { x: 0, opacity: 1 }, exit: (d: number) => ({ x: d * -80, opacity: 0 }) }}
              initial="enter" animate="center" exit="exit" transition={{ type: "spring", stiffness: 260, damping: 32 }}>
              {slides[i].node}
            </motion.section>
          </AnimatePresence>
        </main>
        <footer className="flex h-16 shrink-0 items-center justify-between border-t border-line/70 px-5">
          <button onClick={() => go(i - 1)} disabled={i === 0} className="card inline-flex items-center gap-2 !rounded-full px-4 py-2 text-sm font-medium disabled:opacity-40"><ArrowLeft className="h-4 w-4" />Back</button>
          <div className="flex gap-1.5" aria-hidden>{slides.map((_, n) => <span key={n} className={`h-1.5 rounded-full transition-all ${n === i ? "grad w-6" : "w-1.5 bg-line"}`} />)}</div>
          <button onClick={() => go(i + 1)} disabled={i === slides.length - 1} className="grad inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold text-white shadow-md disabled:opacity-40">Next<ArrowRight className="h-4 w-4" /></button>
        </footer>
      </div>
    </ThemeScope>
  );
}
