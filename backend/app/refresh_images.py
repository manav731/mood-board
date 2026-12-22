"""Give pins saved earlier a working picture and a blurred preview.

Usage (from the backend folder):  python -m app.refresh_images
Safe to run on every deploy: it only looks at pins that still need it.
"""

import psycopg
from psycopg.rows import dict_row

from app.config import settings
from app.errors import ApiError
from app.services import artic


def main() -> None:
    updated = 0
    with psycopg.connect(settings.database_url, autocommit=True, row_factory=dict_row) as conn:
        rows = conn.execute(
            """SELECT DISTINCT external_id FROM pins
               WHERE lqip IS NULL AND image_url LIKE 'https://www.artic.edu/%' LIMIT 50"""
        ).fetchall()
        for row in rows:
            try:
                art = artic.get_artwork(row["external_id"])
            except ApiError:
                print("Art Institute API unavailable: will try again on the next deploy.")
                break
            if art:
                updated += conn.execute(
                    "UPDATE pins SET image_url = %s, lqip = %s WHERE external_id = %s",
                    (art["image_url"], art["lqip"], art["id"]),
                ).rowcount
    print(f"Pictures refreshed on {updated} pins.")


if __name__ == "__main__":
    main()
