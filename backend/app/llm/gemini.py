"""Gemini chat over plain HTTPS: JSON generation and token streaming, with retry and a fallback model.

Thinking is kept minimal because latency matters more than deliberation for routing and for answering from given evidence.
The key is read from the environment and never logged.
"""
import json
import os
import time
import urllib.error
import urllib.request
from typing import Iterator

import app.core.config  # noqa: F401  (loads .env)

BASE = "https://generativelanguage.googleapis.com/v1beta"


class LLMError(RuntimeError):
    pass


def _models() -> list[str]:
    primary = os.environ.get("CHAT_MODEL", "gemini-3.5-flash-lite")
    fallback = os.environ.get("FALLBACK_MODEL", "")
    return [primary] + ([fallback] if fallback and fallback != primary else [])


def _key() -> str:
    key = os.environ.get("GEMINI_API_KEY", "")
    if not key or key == "your-key-here":
        raise LLMError("GEMINI_API_KEY is not set")
    return key


def _body(prompt: str, system: str | None, thinking: str, json_schema: dict | None) -> dict:
    gen: dict = {"thinkingConfig": {"thinkingLevel": thinking}, "temperature": 0.0}
    if json_schema is not None:
        gen["responseMimeType"] = "application/json"
        gen["responseSchema"] = json_schema
    body = {"contents": [{"role": "user", "parts": [{"text": prompt}]}], "generationConfig": gen}
    if system:
        body["systemInstruction"] = {"parts": [{"text": system}]}
    return body


def _open(model: str, method: str, body: dict, timeout: int):
    req = urllib.request.Request(
        f"{BASE}/models/{model}:{method}", data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "x-goog-api-key": _key()},
    )
    return urllib.request.urlopen(req, timeout=timeout)


def _with_fallback(call):
    """Try each model; retry briefly on overload or rate limit before moving to the next model."""
    last = "no model configured"
    for model in _models():
        for attempt in range(3):
            try:
                return call(model)
            except urllib.error.HTTPError as e:
                last = f"{model}: HTTP {e.code}"
                if e.code in (429, 500, 503):
                    time.sleep(1.5 * (attempt + 1))
                    continue
                raise LLMError(f"{last} {e.read().decode()[:200]}") from None
            except (urllib.error.URLError, TimeoutError):
                last = f"{model}: network error"
                time.sleep(1.5 * (attempt + 1))
    raise LLMError(f"all models failed ({last})")


def _record_usage(usage: dict | None, data: dict) -> None:
    """Copy Gemini's token counts into the caller's dict. Thinking tokens are billed as output, so they are counted separately."""
    meta = data.get("usageMetadata") if usage is not None else None
    if meta:
        usage["input"] = meta.get("promptTokenCount", 0)
        usage["output"] = meta.get("candidatesTokenCount", 0)
        usage["thinking"] = meta.get("thoughtsTokenCount", 0)


def generate_json(prompt: str, schema: dict, system: str | None = None, thinking: str = "minimal", usage: dict | None = None) -> dict:
    def call(model):
        with _open(model, "generateContent", _body(prompt, system, thinking, schema), 60) as r:
            data = json.load(r)
        _record_usage(usage, data)
        parts = data["candidates"][0]["content"]["parts"]
        return json.loads("".join(p.get("text", "") for p in parts if not p.get("thought")))
    try:
        return _with_fallback(call)
    except (KeyError, IndexError, json.JSONDecodeError) as e:
        raise LLMError(f"unparseable model output: {e}") from None


def stream_text(prompt: str, system: str | None = None, thinking: str = "minimal", usage: dict | None = None) -> Iterator[str]:
    """Yield text pieces as they arrive (server-sent events). Fallback applies only before the first byte."""
    def open_stream(model):
        return _open(model, "streamGenerateContent?alt=sse", _body(prompt, system, thinking, None), 90)
    resp = _with_fallback(open_stream)
    with resp:
        for raw in resp:
            line = raw.decode("utf-8", "replace").strip()
            if not line.startswith("data:"):
                continue
            try:
                data = json.loads(line[5:])
                _record_usage(usage, data)   # the last streamed chunk carries the final totals
                for p in data["candidates"][0]["content"]["parts"]:
                    if p.get("text") and not p.get("thought"):
                        yield p["text"]
            except (KeyError, IndexError, json.JSONDecodeError):
                continue
