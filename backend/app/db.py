"""Database access: a small pool of PostgreSQL connections, shared by all requests."""

from collections.abc import Iterator

from psycopg import Connection
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

_pool: ConnectionPool | None = None


def open_pool(database_url: str) -> None:
    global _pool
    _pool = ConnectionPool(
        database_url,
        min_size=1,
        max_size=5,
        kwargs={
            "row_factory": dict_row,  # rows come back as dicts: row["title"]
            "autocommit": True,  # each statement commits; multi-step writes use conn.transaction()
            "prepare_threshold": None,  # works behind Supabase's connection pooler too
        },
        open=True,
    )


def close_pool() -> None:
    if _pool is not None:
        _pool.close()


def get_conn() -> Iterator[Connection]:
    """FastAPI dependency: lends one connection to a request, then returns it to the pool."""
    assert _pool is not None, "Database pool is not open"
    with _pool.connection() as conn:
        yield conn
