"""Settings from environment variables. A local .env file is read if present (never overrides real env)."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]


def _load_dotenv(path: Path) -> None:
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, _, value = line.partition("=")
            os.environ.setdefault(key.strip(), value.strip())


_load_dotenv(ROOT / ".env")


def postgres_dsn() -> str:
    g = os.environ.get
    return (
        f"host={g('POSTGRES_HOST', 'localhost')} port={g('POSTGRES_PORT', '5432')} "
        f"dbname={g('POSTGRES_DB', 'reps')} user={g('POSTGRES_USER', 'reps')} "
        f"password={g('POSTGRES_PASSWORD', 'reps')}"
    )
