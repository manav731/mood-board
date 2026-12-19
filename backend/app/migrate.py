"""Apply schema.sql to the database in DATABASE_URL.

Usage (from the backend folder):  python -m app.migrate
"""

from pathlib import Path

import psycopg

from app.config import settings

SCHEMA = Path(__file__).resolve().parent.parent / "schema.sql"


def main() -> None:
    if not settings.database_url:
        raise SystemExit("DATABASE_URL is not set")
    with psycopg.connect(settings.database_url, autocommit=True) as conn:
        conn.execute(SCHEMA.read_text())
    print("Schema applied.")


if __name__ == "__main__":
    main()
