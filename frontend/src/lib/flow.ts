import type { Turn } from "@/hooks/useSearchSession";

export type StageId = "ask" | "scope" | "route" | "retrieve" | "answer" | "tier";
export type StageStatus = "pending" | "active" | "done" | "skipped";
export interface FlowState { status: Record<StageId, StageStatus>; ms: Partial<Record<StageId, number>>; running: boolean }

export const STAGES: { id: StageId; label: string; where: string }[] = [
  { id: "ask", label: "You ask", where: "Browser" },
  { id: "scope", label: "Access", where: "Postgres" },
  { id: "route", label: "Route", where: "Gemini" },
  { id: "retrieve", label: "Retrieve", where: "Qdrant" },
  { id: "answer", label: "Answer", where: "Gemini" },
  { id: "tier", label: "Tier", where: "Code" },
];

/** Derives where a question currently is in the pipeline from the real stream events. No timers, no guessing. */
export function flowState(turn?: Turn): FlowState {
  const status: Record<StageId, StageStatus> = { ask: "pending", scope: "pending", route: "pending", retrieve: "pending", answer: "pending", tier: "pending" };
  const ms: FlowState["ms"] = {};
  if (!turn) return { status, ms, running: false };
  const running = turn.status === "loading" || turn.status === "streaming";
  const step = (id: string) => turn.trace.find((t) => t.id === id);
  status.ask = "done";

  const scope = step("scope"), route = step("route"), retrieve = step("retrieve");
  status.scope = scope ? "done" : running ? "active" : "pending";
  if (scope?.ms != null) ms.scope = scope.ms;
  if (route?.ms != null) ms.route = route.ms;
  if (retrieve?.ms != null) ms.retrieve = retrieve.ms;

  const refused = turn.tier === "out_of_scope";
  status.route = route ? "done" : scope && running ? "active" : "pending";
  status.retrieve = refused && !retrieve ? "skipped" : retrieve ? "done" : scope && running ? "active" : "pending";

  const answerCalled = !!step("ground") || !!step("fallback") || turn.status === "streaming" || (turn.tier === "grounded" || turn.tier === "general");
  const answerSkipped = refused || (turn.tier === "no_results" && !step("ground"));
  const done = turn.status === "done";
  status.answer = answerSkipped ? "skipped" : done ? "done" : (route && retrieve) || answerCalled ? "active" : "pending";
  const ans = turn.timings?.answer_ms ?? turn.timings?.general_ms;
  if (ans) ms.answer = ans;

  status.tier = turn.tier ? "done" : status.answer === "active" ? "active" : "pending";
  if (turn.status === "error") for (const k of Object.keys(status) as StageId[]) if (status[k] === "active") status[k] = "pending";
  return { status, ms, running };
}
