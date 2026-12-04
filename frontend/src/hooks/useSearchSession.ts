"use client";
import { useCallback, useRef, useState } from "react";
import type { Citation, Tier, Timings, Tokens } from "@/lib/api";
import { streamSearch, type StreamEvent } from "@/lib/stream";

export interface TraceStep { id: string; title: string; detail: string; ms: number | null; status: "running" | "done" }
export interface Turn {
  id: number; query: string; startedAt: number;
  status: "loading" | "streaming" | "done" | "error";
  tier?: Tier; text: string; trace: TraceStep[]; citations: Citation[]; timings?: Timings; tokens?: Tokens; error?: string;
}

const finishRunning = (trace: TraceStep[]): TraceStep[] => trace.map((s) => (s.status === "running" ? { ...s, status: "done" } : s));

/** Pure reducer for one stream event: easy to reason about, and it keeps the hook below small. */
export function applyEvent(t: Turn, e: StreamEvent): Turn {
  switch (e.type) {
    case "trace": {
      const step: TraceStep = { id: e.id, title: e.title, detail: e.detail, ms: e.ms, status: e.ms == null ? "running" : "done" };
      const rest = finishRunning(t.trace).filter((s) => s.id !== e.id);
      return { ...t, trace: [...rest, step] };
    }
    case "tier": return { ...t, tier: e.tier, trace: finishRunning(t.trace) };
    case "token": return { ...t, status: "streaming", text: t.text + e.text, trace: finishRunning(t.trace) };
    case "citations": return { ...t, citations: e.items };
    case "final": return { ...t, status: "done", tier: e.tier, text: e.answer, citations: e.citations, timings: e.timings, tokens: e.tokens, trace: finishRunning(t.trace) };
    case "error": return { ...t, status: "error", error: e.message, trace: finishRunning(t.trace) };
  }
}

export function useSearchSession(userId: string | undefined) {
  const [turns, setTurns] = useState<Turn[]>([]);   // newest first
  const seq = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const busy = turns[0]?.status === "loading" || turns[0]?.status === "streaming";

  const ask = useCallback(async (query: string) => {
    const q = query.trim();
    if (!q || !userId) return;
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    const id = ++seq.current;
    const patch = (fn: (t: Turn) => Turn) => setTurns((all) => all.map((t) => (t.id === id ? fn(t) : t)));
    setTurns((all) => [{ id, query: q, startedAt: Date.now(), status: "loading", text: "", trace: [], citations: [] }, ...all]);
    try {
      await streamSearch(userId, q, (e) => patch((t) => applyEvent(t, e)), ctrl.signal);
      patch((t) => (t.status === "loading" || t.status === "streaming" ? { ...t, status: "done" } : t));
    } catch (err) {
      if (ctrl.signal.aborted) return;
      const msg = err instanceof TypeError ? "Cannot reach the search service. Is the API running?" : (err as Error).message;
      patch((t) => ({ ...t, status: "error", error: msg }));
    }
  }, [userId]);

  const clear = useCallback(() => { abort.current?.abort(); setTurns([]); }, []);
  return { turns, ask, clear, busy };
}
