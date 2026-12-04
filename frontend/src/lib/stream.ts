import { API, type Citation, type Tier, type Timings, type Tokens } from "./api";

export type StreamEvent =
  | { type: "trace"; id: string; title: string; detail: string; ms: number | null }
  | { type: "tier"; tier: Tier }
  | { type: "token"; text: string }
  | { type: "citations"; items: Citation[] }
  | { type: "final"; tier: Tier; answer: string; intent: string; citations: Citation[]; timings: Timings; tokens?: Tokens }
  | { type: "error"; message: string };

/** POST + server-sent events. EventSource cannot POST, so the stream is read with fetch and parsed here. */
export async function streamSearch(
  userId: string, query: string, onEvent: (e: StreamEvent) => void, signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${API}/search`, {
    method: "POST", signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId, query }),
  });
  if (!res.ok || !res.body) throw new Error(res.status === 404 ? "This user is not available." : `Search failed (${res.status}).`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    let cut: number;
    while ((cut = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      const data = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
      if (data) onEvent(JSON.parse(data) as StreamEvent);
    }
  }
}
