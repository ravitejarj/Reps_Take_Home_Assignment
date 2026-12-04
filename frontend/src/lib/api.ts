// Use 127.0.0.1, not localhost: on Windows, localhost tries IPv6 first and adds about 2 s per request.
export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

export type Tier = "grounded" | "general" | "no_results" | "out_of_scope";

export interface Company { id: string; name: string; description: string; active_users: number }
export interface CompanyUser {
  id: string; username: string; display_name: string; role: string; segment: string;
  plays: string[]; submissions: number; has_access: boolean;
}
export interface Rep { id: string; title: string; type: "watch" | "practice"; asset_type: string | null; thumbnail_url: string | null }
export interface Play { id: string; title: string; description: string; reps: Rep[] }
export interface Profile {
  id: string; username: string; display_name: string; role: string; segment: string;
  company: { id: string; name: string };
  plays: Play[];
  submissions: { id: string; title: string; type: string; score: number | null }[];
}
export interface Suggestion { text: string; kind: "knowledge" | "history" | "general" | "proprietary" | "out_of_scope" }

export interface Citation {
  marker: string; label: string; title: string;
  source: "knowledge" | "submission" | "feedback";
  kind: "page" | "table" | "segment" | "text" | "image" | "feedback";
  asset_id: string; file_name: string; asset_type: string;
  citation: { page?: number; table?: string; start?: string; end?: string; score?: number };
  snippet: string; brands: string[];
  thumbnail_url: string | null; file_url: string | null;
}
export type Timings = Partial<Record<
  "scope_ms" | "router_ms" | "retrieval_ms" | "route_and_retrieve_wall_ms" | "answer_ms" | "general_ms" | "first_token_ms" | "total_ms", number | null>>;

export interface Usage { input: number; output: number; thinking: number }
export interface Tokens { router: Usage; answer: Usage; total_input: number; total_output: number }

export async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}
export const abs = (rel: string) => `${API}${rel}`;

export async function postJson(path: string, body: unknown): Promise<void> {
  const res = await fetch(`${API}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${res.status}`);
}
export interface Recommendation { kind: "related" | "practice"; title: string; reason: string; asset_id: string | null; thumbnail_url: string | null }
export interface Transcript { file_name: string; type: string; segments: { start: string; end: string; text: string; speaker?: string }[] }
