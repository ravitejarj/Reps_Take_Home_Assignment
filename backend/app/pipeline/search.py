"""Step 3: the router pipeline. A generator of UI events, so the API can stream them straight to the browser.

Flow:   scope (Postgres)  ->  router (LLM) in parallel with retrieval (Qdrant)  ->  one streamed answer call that either
answers from the evidence or says NO_ANSWER  ->  tier decision.

Tiers:  grounded | general | no_results | out_of_scope
Access is decided before any LLM sees text: retrieval is already restricted to the user's allowed scope.
"""
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Iterator

import psycopg

from app.core import messages
from app.db.permissions import get_allowed_scope
from app.llm import prompts
from app.llm.gemini import LLMError, generate_json, stream_text
from app.retrieval.hybrid import hybrid_search

SENTINEL = "NO_ANSWER"
TOP_K = 6
# Answer-from-evidence needs a little reasoning to reconcile wording ("cooling costs" vs "cooling energy costs"). At "minimal" it
# refused valid answers; at "low" it is correct at the same speed. The router stays at "minimal".
ANSWER_THINKING = os.environ.get("ANSWER_THINKING", "low")


class SentinelGate:
    """Holds back the first few characters of a stream until we know whether the model answered or said NO_ANSWER."""

    def __init__(self):
        self.buf = ""
        self.decision = None   # None | "answer" | "no_answer"

    def feed(self, piece: str) -> str:
        if self.decision == "answer":
            return piece
        if self.decision == "no_answer":
            return ""
        self.buf += piece
        s = self.buf.lstrip()
        if len(s) < len(SENTINEL) and SENTINEL.startswith(s):
            return ""                                   # could still turn out to be the sentinel
        if s.startswith(SENTINEL):
            self.decision = "no_answer"
            return ""
        self.decision, out, self.buf = "answer", self.buf, ""
        return out

    def finish(self) -> str:
        if self.decision is None:
            s = self.buf.strip()
            self.decision = "answer" if s and not SENTINEL.startswith(s) else "no_answer"
            out = self.buf if self.decision == "answer" else ""
            self.buf = ""
            return out
        return ""


def cited_markers(text: str) -> list[int]:
    found = []
    for m in re.finditer(r"\[(E\d+(?:\s*,\s*E\d+)*)\]", text):
        found += [int(n) for n in re.findall(r"E(\d+)", m.group(1))]
    return list(dict.fromkeys(found))


def _words(text: str) -> Iterator[str]:
    for w in re.findall(r"\S+\s*", text):
        yield w


def _user_context(conn: psycopg.Connection, user_id: str) -> tuple[str, list[str]]:
    name = conn.execute("SELECT c.name FROM users u JOIN companies c ON c.id = u.company_id WHERE u.id = %s", (user_id,)).fetchone()[0]
    titles = [r[0] for r in conn.execute(
        "SELECT p.title FROM play_assignments a JOIN plays p ON p.id = a.play_id WHERE a.user_id = %s AND p.is_active", (user_id,))]
    return name, titles


def _ms(t0: float) -> int:
    return round((time.perf_counter() - t0) * 1000)


def _tokens(router: dict, answer: dict) -> dict:
    """Token usage reported by Gemini for the calls this request made. Embedding calls report none, so they are not counted."""
    def one(u): return {"input": u.get("input", 0), "output": u.get("output", 0), "thinking": u.get("thinking", 0)}
    r, a = one(router), one(answer)
    return {"router": r, "answer": a, "total_input": r["input"] + a["input"], "total_output": r["output"] + r["thinking"] + a["output"] + a["thinking"]}


def run_search(conn: psycopg.Connection, qc, user_id: str, query: str) -> Iterator[dict]:
    t_start = time.perf_counter()
    timings: dict[str, int] = {}
    router_usage: dict = {}
    answer_usage: dict = {}

    # 1. Access scope (deterministic, from Postgres)
    t = time.perf_counter()
    scope = get_allowed_scope(conn, user_id)
    if scope is None:
        yield {"type": "error", "message": "Unknown or inactive user."}
        return
    company_name, play_titles = _user_context(conn, user_id)
    timings["scope_ms"] = _ms(t)
    yield {"type": "trace", "id": "scope", "title": "Resolved your access",
           "detail": f"{company_name}: {len(scope.play_ids)} assigned play(s), {len(scope.knowledge_asset_ids)} knowledge source(s), "
                     f"{len(scope.submission_ids)} of your own submission(s). Nothing else is searchable.", "ms": timings["scope_ms"]}

    # 2. Router (LLM) and retrieval (Qdrant) run in parallel
    def route():
        t = time.perf_counter()
        try:
            r = generate_json(prompts.build_router_prompt(query, company_name, play_titles), prompts.ROUTER_SCHEMA, prompts.ROUTER_SYSTEM, usage=router_usage)
            intent = r.get("intent") if r.get("intent") in prompts.INTENTS else "scoped_search"
            return intent, r.get("reason", ""), _ms(t), None
        except LLMError as e:   # fail safe: scoped search still runs through the scope filter and grounding check
            return "scoped_search", "router unavailable, defaulted to scoped search", _ms(t), str(e)

    def retrieve():
        t = time.perf_counter()
        hits, info = hybrid_search(qc, query, scope, limit=TOP_K)
        return hits, info, _ms(t)

    t = time.perf_counter()
    with ThreadPoolExecutor(max_workers=2) as pool:
        f_route, f_ret = pool.submit(route), pool.submit(retrieve)
        intent, reason, timings["router_ms"], route_err = f_route.result()
        hits, info, timings["retrieval_ms"] = f_ret.result()
    timings["route_and_retrieve_wall_ms"] = _ms(t)
    yield {"type": "trace", "id": "route", "title": "Understood your question",
           "detail": f"Intent: {intent}. {reason}", "ms": timings["router_ms"]}

    # 3. Out of scope: refuse, no evidence is shown to anyone
    if intent == "out_of_scope":
        yield {"type": "tier", "tier": "out_of_scope"}
        for w in _words(messages.OUT_OF_SCOPE):
            yield {"type": "token", "text": w}
        timings["total_ms"] = _ms(t_start)
        yield {"type": "final", "tier": "out_of_scope", "answer": messages.OUT_OF_SCOPE, "intent": intent, "citations": [], "timings": timings, "tokens": _tokens(router_usage, answer_usage)}
        return

    evidence = [dict(h.payload) for h in hits]
    yield {"type": "trace", "id": "retrieve", "title": "Searched your materials",
           "detail": (f"{len(hits)} passage(s) from {len({e['asset_id'] for e in evidence})} source(s)"
                      + (f"; brands: {', '.join(info.brands_in_results)}" if info.brands_in_results else "")
                      + ("; shared ingredient asked, results span several brands" if info.needs_brand_disambiguation else "")
                      if hits else "No passages in your scope matched."), "ms": timings["retrieval_ms"]}

    # 4. Answer from evidence (streamed). NO_ANSWER means the evidence does not contain it.
    gate, answer_parts, t_answer = SentinelGate(), [], time.perf_counter()
    first_token_ms = None
    started = False
    if hits:
        yield {"type": "trace", "id": "ground", "title": "Checking the evidence answers it", "detail": "The model may only use these passages.", "ms": None}
        try:
            for piece in stream_text(prompts.build_answer_prompt(query, evidence, info.needs_brand_disambiguation), prompts.ANSWER_SYSTEM, ANSWER_THINKING, usage=answer_usage):
                out = gate.feed(piece)
                if out:
                    if not started:
                        started = True
                        first_token_ms = _ms(t_start)
                        yield {"type": "tier", "tier": "grounded"}
                    answer_parts.append(out)
                    yield {"type": "token", "text": out}
            tail = gate.finish()
            if tail:
                if not started:
                    started = True
                    first_token_ms = _ms(t_start)
                    yield {"type": "tier", "tier": "grounded"}
                answer_parts.append(tail)
                yield {"type": "token", "text": tail}
        except LLMError as e:
            yield {"type": "error", "message": f"The language model is unavailable: {e}"}
            return
    timings["answer_ms"] = _ms(t_answer)

    if started:   # grounded answer
        answer = "".join(answer_parts)
        used = [n for n in cited_markers(answer) if 1 <= n <= len(evidence)] or list(range(1, min(3, len(evidence)) + 1))
        citations = [{"marker": f"E{n}", "label": evidence[n - 1]["citation_label"], "title": evidence[n - 1]["title"],
                      "source": evidence[n - 1]["source"], "kind": evidence[n - 1]["kind"], "asset_id": evidence[n - 1]["asset_id"],
                      "file_name": evidence[n - 1]["file_name"], "asset_type": evidence[n - 1]["asset_type"],
                      "citation": evidence[n - 1]["citation"], "snippet": evidence[n - 1]["text"][:300],
                      "brands": evidence[n - 1].get("brands", [])} for n in used]
        yield {"type": "citations", "items": citations}
        timings["first_token_ms"] = first_token_ms
        timings["total_ms"] = _ms(t_start)
        yield {"type": "final", "tier": "grounded", "answer": answer, "intent": intent, "citations": citations, "timings": timings, "tokens": _tokens(router_usage, answer_usage)}
        return

    # 5. Not grounded
    if intent == "general_sales":
        yield {"type": "tier", "tier": "general"}
        yield {"type": "trace", "id": "fallback", "title": "Not in your materials", "detail": "Using general sales knowledge, with a disclaimer.", "ms": None}
        disclaimer = messages.GENERAL_DISCLAIMER + "\n\n"
        parts = [disclaimer]
        yield {"type": "token", "text": disclaimer}
        t_gen, first = time.perf_counter(), True
        try:
            for piece in stream_text(query, prompts.GENERAL_SYSTEM, usage=answer_usage):
                if first:
                    timings["first_token_ms"], first = _ms(t_start), False
                parts.append(piece)
                yield {"type": "token", "text": piece}
        except LLMError as e:
            yield {"type": "error", "message": f"The language model is unavailable: {e}"}
            return
        timings["general_ms"] = _ms(t_gen)
        timings["total_ms"] = _ms(t_start)
        yield {"type": "final", "tier": "general", "answer": "".join(parts), "intent": intent, "citations": [], "timings": timings, "tokens": _tokens(router_usage, answer_usage)}
        return

    yield {"type": "tier", "tier": "no_results"}
    for w in _words(messages.NO_RESULTS):
        yield {"type": "token", "text": w}
    timings["total_ms"] = _ms(t_start)
    yield {"type": "final", "tier": "no_results", "answer": messages.NO_RESULTS, "intent": intent, "citations": [], "timings": timings, "tokens": _tokens(router_usage, answer_usage)}
