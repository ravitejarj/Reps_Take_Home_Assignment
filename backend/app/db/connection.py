import psycopg

from app.core.config import postgres_dsn


def connect() -> psycopg.Connection:
    return psycopg.connect(postgres_dsn())
