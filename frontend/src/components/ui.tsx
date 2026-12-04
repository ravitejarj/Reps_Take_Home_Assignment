"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Atom, BrainCircuit, MoonStar, Moon, Pill, Server, Sun } from "lucide-react";
import type { IconKey } from "@/lib/themes";

const ICONS = { pill: Pill, moon: MoonStar, server: Server, brain: BrainCircuit, atom: Atom } as const;
export function CompanyIcon({ icon, className }: { icon: IconKey; className?: string }) {
  const I = ICONS[icon];
  return <I className={className} aria-hidden />;
}

/** Sets data-company so the single accent color switches. Nothing else changes per company. */
export function ThemeScope({ companyId, children }: { companyId?: string; children: ReactNode }) {
  return (
    <div data-company={companyId} className="wash relative z-10 min-h-screen overflow-x-clip">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="animate-float absolute -left-24 top-28 h-80 w-80 rounded-full bg-accent/20 blur-3xl" />
        <div className="animate-float-slow absolute -right-20 top-0 h-96 w-96 rounded-full bg-accent-2/25 blur-3xl" />
        <div className="dot-grid absolute inset-x-0 top-0 h-[26rem]" />
      </div>
      {children}
    </div>
  );
}

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("theme", next ? "dark" : "light"); } catch { /* private mode */ }
    setDark(next);
  };
  return (
    <button onClick={toggle} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="grid h-8 w-8 place-items-center rounded-md text-muted transition hover:bg-surface-2 hover:text-ink">
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

export interface Crumb { label: string; href?: string }
export function Header({ crumbs = [], right }: { crumbs?: Crumb[]; right?: ReactNode }) {
  return (
    <motion.header initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="sticky top-0 z-20 glass border-b border-line/70">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-5 text-sm">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight"><span className="grad h-5 w-5 rounded-md" />Reps Search</Link>
        {crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-2 text-muted">
            <span aria-hidden>/</span>
            {c.href ? <Link href={c.href} className="hover:text-ink">{c.label}</Link> : <span className="text-ink">{c.label}</span>}
          </span>
        ))}
        <div className="ml-auto flex items-center gap-1">{right}<Link href="/walkthrough" className="hidden rounded-md px-2.5 py-1.5 text-xs text-muted transition hover:bg-surface-2 hover:text-ink sm:block">Walkthrough</Link><Link href="/explain" className="hidden rounded-md px-2.5 py-1.5 text-xs font-medium text-accent-fg transition hover:bg-surface-2 sm:block">Explain mode</Link><ThemeToggle /></div>
      </div>
    </motion.header>
  );
}

export const Skeleton = ({ className = "" }: { className?: string }) => <div className={`skeleton ${className}`} />;

export function ErrorNote({ title, hint }: { title: string; hint?: string }) {
  return (
    <div role="alert" className="mx-auto max-w-md rounded-lg border border-line bg-surface p-5 text-center text-sm">
      <p className="font-medium">{title}</p>
      {hint && <p className="mt-1 text-muted">{hint}</p>}
    </div>
  );
}

/** Fades and rises into place. Pass index to stagger a list. */
export function Rise({ children, i = 0, className = "" }: { children: ReactNode; i?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: Math.min(i, 10) * 0.045, ease: [0.2, 0.8, 0.2, 1] }}>{children}</motion.div>
  );
}
