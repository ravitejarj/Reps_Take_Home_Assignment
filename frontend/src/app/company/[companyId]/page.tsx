"use client";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { UserCard } from "@/components/cards";
import { CompanyIcon, ErrorNote, Header, Skeleton, ThemeScope } from "@/components/ui";
import { API, getJson, type Company, type CompanyUser } from "@/lib/api";
import { themeOf } from "@/lib/themes";

export default function CompanyPage() {
  const { companyId } = useParams<{ companyId: string }>();
  const theme = themeOf(companyId);
  const [company, setCompany] = useState<Company | null>(null);
  const [users, setUsers] = useState<CompanyUser[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [onlyContent, setOnlyContent] = useState(true);
  const [q, setQ] = useState("");

  useEffect(() => {
    getJson<Company[]>("/companies").then((all) => setCompany(all.find((c) => c.id === companyId) ?? null)).catch(() => setFailed(true));
    getJson<CompanyUser[]>(`/companies/${companyId}/users`).then(setUsers).catch(() => setFailed(true));
  }, [companyId]);

  const withContent = users?.filter((u) => u.has_access).length ?? 0;
  const shown = useMemo(() => (users ?? []).filter((u) => (!onlyContent || u.has_access)
    && (u.display_name + u.plays.join(" ")).toLowerCase().includes(q.toLowerCase())), [users, onlyContent, q]);

  return (
    <ThemeScope companyId={companyId}>
      <Header crumbs={[{ label: "Companies", href: "/" }, { label: theme.short }]} />
      <main className="mx-auto max-w-6xl px-5 pb-20 pt-12">
        <div className="grad relative overflow-hidden rounded-3xl p-8 text-white shadow-xl shadow-accent/25 sm:p-10">
          <div aria-hidden className="absolute -right-10 -top-16 h-64 w-64 rounded-full bg-white/15" />
          <div aria-hidden className="absolute -bottom-16 right-40 h-48 w-48 rounded-full bg-black/10" />
          <CompanyIcon icon={theme.icon} className="absolute right-8 top-8 h-20 w-20 text-white/30" />
          <p className="text-xs font-semibold uppercase tracking-widest text-white/80">2 · Choose a person</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{company?.name ?? theme.short}</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/90 sm:text-base">{company?.description ?? theme.tagline}</p>
          {users && <div className="mt-6 flex flex-wrap gap-2 text-sm"><span className="rounded-full bg-white/20 px-3 py-1 backdrop-blur">{users.length} active people</span><span className="rounded-full bg-white/20 px-3 py-1 backdrop-blur">{withContent} with assigned content</span></div>}
        </div>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a person or course" aria-label="Find a person or course"
            className="w-full flex-1 rounded-xl border border-line bg-surface px-4 py-3 text-sm outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/15" />
          <div role="group" aria-label="Filter" className="flex gap-1 text-sm">
            {[{ v: true, l: `With content · ${withContent}` }, { v: false, l: `Everyone · ${users?.length ?? 0}` }].map((o) => (
              <button key={String(o.v)} onClick={() => setOnlyContent(o.v)} aria-pressed={onlyContent === o.v}
                className={`rounded-md px-3 py-1.5 ${onlyContent === o.v ? "bg-accent/10 font-medium text-accent-fg" : "text-muted hover:text-ink"}`}>{o.l}</button>
            ))}
          </div>
        </div>

        {failed ? <div className="mt-10"><ErrorNote title="Cannot reach the search service" hint={`Expected at ${API}`} /></div> : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {users ? shown.map((u, i) => <UserCard key={u.id} user={u} companyId={companyId} i={i} />)
              : Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}
          </div>
        )}
        {users && shown.length === 0 && <p className="mt-12 text-center text-sm text-muted">No one matches.</p>}
      </main>
    </ThemeScope>
  );
}
