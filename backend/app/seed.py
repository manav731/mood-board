"""Create a demo account with a few boards of real artworks.

Usage (from the backend folder, with DEMO_EMAIL and DEMO_PASSWORD set):
    python -m app.seed

Does nothing if DEMO_EMAIL/DEMO_PASSWORD are unset or the account already exists,
so it is safe to run on every deploy.
"""

import os

import psycopg
from psycopg.rows import dict_row

from app.config import settings
from app.security import hash_password
from app.services import artic

DEMO_BOARDS = [
    {
        "title": "Blue hour",
        "description": "Night streets, lamplight and long shadows for the late-night cafe campaign.",
        "searches": [("Nighthawks", 1), ("nocturne", 2), ("moonlight", 2)],
        "notes": ["Anchor image: warm light spilling into a cold street.", "", "Use this blue for the menu cards."],
    },
    {
        "title": "Garden light",
        "description": "Soft greens and dappled sun for the spring packaging range.",
        "searches": [("water lilies", 2), ("garden", 2), ("flowers still life", 1)],
        "notes": ["The palette we keep coming back to.", "", "", "Too busy? Keep for texture only."],
    },
    {
        "title": "Sea and weather",
        "description": "Wind, spray and big skies. References for the outdoor gear lookbook.",
        "searches": [("Hokusai wave", 1), ("Winslow Homer", 2), ("storm at sea", 2)],
        "notes": ["Hero layout: the curl of the wave framing the type.", "Grey-green water, not navy."],
    },
]


def main() -> None:
    email = os.environ.get("DEMO_EMAIL", "").strip().lower()
    password = os.environ.get("DEMO_PASSWORD", "")
    if not email or not password:
        print("DEMO_EMAIL / DEMO_PASSWORD not set: skipping demo seed.")
        return

    with psycopg.connect(settings.database_url, autocommit=True, row_factory=dict_row) as conn:
        if conn.execute("SELECT 1 FROM users WHERE email = %s", (email,)).fetchone():
            print(f"Demo account {email} already exists: skipping.")
            return

        # Gather artworks first, so a failing art API leaves no half-made account.
        boards = []
        for spec in DEMO_BOARDS:
            artworks, seen = [], set()
            for query, count in spec["searches"]:
                for item in artic.search(query, page=1, limit=6)["items"]:
                    if item["id"] not in seen and count > 0:
                        artworks.append(item)
                        seen.add(item["id"])
                        count -= 1
            boards.append((spec, artworks))

        with conn.transaction():
            user = conn.execute(
                "INSERT INTO users (email, password_hash) VALUES (%s, %s) RETURNING id",
                (email, hash_password(password)),
            ).fetchone()
            for spec, artworks in boards:
                board = conn.execute(
                    "INSERT INTO boards (user_id, title, description) VALUES (%s, %s, %s) RETURNING id",
                    (user["id"], spec["title"], spec["description"]),
                ).fetchone()
                for position, art in enumerate(artworks):
                    note = spec["notes"][position] if position < len(spec["notes"]) else ""
                    conn.execute(
                        """INSERT INTO pins (board_id, external_id, title, artist, date_display,
                                             image_url, lqip, alt_text, note, position)
                           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
                        (board["id"], art["id"], art["title"], art["artist"], art["date_display"],
                         art["image_url"], art["lqip"], art["alt_text"], note, position),
                    )
    print(f"Demo account {email} created with {len(boards)} boards.")


if __name__ == "__main__":
    main()
