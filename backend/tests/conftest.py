import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.db.connection import connect  # noqa: E402


@pytest.fixture(scope="session")
def conn():
    with connect() as c:
        yield c
