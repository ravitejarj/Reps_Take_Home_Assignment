"use client";
import Link from "next/link";
import { ArrowRight, BookOpen, Lock, Mic } from "lucide-react";
import type { Company, CompanyUser } from "@/lib/api";
import { initials, themeOf } from "@/lib/themes";
import { CompanyIcon, Rise } from "./ui";

export function CompanyCard({ company, i = 0 }: { company: Company; i?: number }) {
  const theme = themeOf(company.id);
  return (
    <Rise i={i}>
      <Link href={`/company/${company.id}`} data-company={company.id}
        className="lift card group block overflow-hidden focus-visible:outline-2 focus-visible:outline-accent">
        <div className="grad relative h-24 overflow-hidden">
          <div aria-hidden className="absolute -right-6 -top-10 h-36 w-36 rounded-full bg-white/20" />
          <div aria-hidden className="absolute -bottom-12 left-16 h-28 w-28 rounded-full bg-black/10" />
          <CompanyIcon icon={theme.icon} className="absolute bottom-3 left-5 h-9 w-9 text-white drop-shadow" />
          <span className="absolute right-4 top-4 rounded-full bg-white/25 px-2.5 py-0.5 text-xs font-medium text-white backdrop-blur">{company.active_users} people</span>
        </div>
        <div className="p-5">
          <p className="text-lg font-semibold tracking-tight">{company.name}</p>
          <p className="mt-0.5 text-sm text-muted">{theme.tagline}</p>
          <p className="mt-3 flex flex-wrap gap-1.5">{theme.products.map((x) => <span key={x} className="rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-medium text-accent-fg">{x}</span>)}</p>
          <p className="mt-4 flex items-center gap-1.5 text-sm font-medium text-accent-fg">Enter workspace <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></p>
        </div>
      </Link>
    </Rise>
  );
}

export function UserCard({ user, companyId, i = 0 }: { user: CompanyUser; companyId: string; i?: number }) {
  return (
    <Rise i={i}>
      <Link href={`/search/${user.id}`} data-company={companyId}
        className="lift card group flex h-full flex-col p-4 focus-visible:outline-2 focus-visible:outline-accent">
        <div className="flex items-center gap-3">
          <span className="grad grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-sm font-semibold text-white shadow-md shadow-accent/30">{initials(user.display_name)}</span>
          <div className="min-w-0"><p className="truncate font-semibold leading-tight">{user.display_name}</p><p className="truncate text-xs text-muted">{user.role} · {user.segment}</p></div>
        </div>
        <div className="mt-4 flex-1">
          {user.has_access ? (
            <div className="flex flex-wrap gap-1.5">
              {user.plays.slice(0, 2).map((p) => <span key={p} className="inline-flex max-w-full items-center gap-1 rounded-lg bg-accent/10 px-2 py-1 text-xs font-medium text-accent-fg"><BookOpen className="h-3 w-3 shrink-0" /><span className="truncate">{p}</span></span>)}
              {user.plays.length > 2 && <span className="rounded-lg bg-surface-2 px-2 py-1 text-xs text-muted">+{user.plays.length - 2}</span>}
            </div>
          ) : <p className="flex items-start gap-1.5 text-xs text-muted"><Lock className="mt-0.5 h-3 w-3 shrink-0" />Nothing assigned: every search returns no results.</p>}
        </div>
        <div className="mt-4 flex items-center justify-between text-xs text-muted">
          <span className="inline-flex items-center gap-1"><Mic className="h-3 w-3" />{user.submissions} recording{user.submissions === 1 ? "" : "s"}</span>
          <span className="inline-flex items-center gap-1 font-medium text-accent-fg">Search <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" /></span>
        </div>
      </Link>
    </Rise>
  );
}
