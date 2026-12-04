"""Checks the Gemini key works. Never prints the key."""
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
from app.core import config  # noqa: E402,F401  (loads .env)

key = os.environ.get("GEMINI_API_KEY", "")
if not key or key == "your-key-here":
    sys.exit("GEMINI_API_KEY is not set in .env")
print(f"key present, length {len(key)} (value hidden)")


def call(model, method, body):
    req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:{method}",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        msg = json.loads(e.read().decode()).get("error", {}).get("message", "")
        sys.exit(f"{model} {method} failed: HTTP {e.code} {msg[:200]}")


embed_model = os.environ.get("EMBED_MODEL", "gemini-embedding-001")
r = call(embed_model, "embedContent", {"content": {"parts": [{"text": "Air Max cushioning"}]}})
print(f"embedding OK: model={embed_model} dimensions={len(r['embedding']['values'])}")

chat_model = os.environ.get("CHAT_MODEL", "gemini-2.5-flash")
r = call(chat_model, "generateContent", {"contents": [{"parts": [{"text": "Reply with the single word: ready"}]}]})
print("chat OK: model=%s reply=%r" % (chat_model, r["candidates"][0]["content"]["parts"][0]["text"].strip()))
