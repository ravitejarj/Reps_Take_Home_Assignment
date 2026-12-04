"""Gemini embeddings over plain HTTPS (no SDK, so it is easy to swap the provider).

Documents and queries use different task types, which Gemini's embedding model is trained to expect.
The API key is read from the environment and is never logged.
"""
import json
import os
import time
import urllib.error
import urllib.request

import app.core.config  # noqa: F401  (loads .env)

BASE = "https://generativelanguage.googleapis.com/v1beta"
BATCH = 20
MAX_WAIT = 70   # seconds; per-minute quotas reset within a minute


class EmbeddingError(RuntimeError):
    pass


def _retry_delay(err_body: str, default: float) -> float:
    """Gemini says how long to wait on a 429 (details[].retryDelay like '37s')."""
    try:
        for d in json.loads(err_body).get("error", {}).get("details", []):
            if "retryDelay" in d:
                return min(float(d["retryDelay"].rstrip("s")) + 1, MAX_WAIT)
    except (ValueError, AttributeError):
        pass
    return default


def _post(path: str, body: dict, retries: int = 8) -> dict:
    key = os.environ.get("GEMINI_API_KEY", "")
    if not key or key == "your-key-here":
        raise EmbeddingError("GEMINI_API_KEY is not set")
    delay = 2.0
    for attempt in range(retries):
        req = urllib.request.Request(
            f"{BASE}/{path}", data=json.dumps(body).encode(),
            headers={"Content-Type": "application/json", "x-goog-api-key": key},
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            err = e.read().decode()
            if e.code in (429, 500, 503) and attempt < retries - 1:   # rate limit or overload: wait, then retry
                time.sleep(_retry_delay(err, delay) if e.code == 429 else delay)
                delay = min(delay * 2, MAX_WAIT)
                continue
            raise EmbeddingError(f"HTTP {e.code}: {err[:200]}") from None
        except (urllib.error.URLError, TimeoutError):
            if attempt < retries - 1:
                time.sleep(delay)
                delay *= 2
                continue
            raise EmbeddingError("network error talking to Gemini") from None
    raise EmbeddingError("unreachable")


def embed_texts(texts: list[str], task_type: str = "RETRIEVAL_DOCUMENT") -> list[list[float]]:
    model = os.environ.get("EMBED_MODEL", "gemini-embedding-001")
    out = []
    for i in range(0, len(texts), BATCH):
        reqs = [{"model": f"models/{model}", "content": {"parts": [{"text": t}]}, "taskType": task_type}
                for t in texts[i:i + BATCH]]
        resp = _post(f"models/{model}:batchEmbedContents", {"requests": reqs})
        out.extend(e["values"] for e in resp["embeddings"])
    return out


def embed_query(text: str) -> list[float]:
    return embed_texts([text], "RETRIEVAL_QUERY")[0]
