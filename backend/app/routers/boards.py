"""Boards: list, create, read, update, delete, and save artworks to a board.

Every route that takes a board id goes through get_owned_board(), which
returns 404 if the board doesn't exist and 403 if it belongs to someone else.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Response
from psycopg import Connection

from app.db import get_conn
from app.errors import ApiError
from app.schemas import BoardDetailOut, BoardIn, BoardOut, PinIn, PinOut
from app.security import current_user
from app.services import artic

router = APIRouter(prefix="/boards", tags=["boards"])

BoardId = Annotated[int, Path(gt=0, le=2**63 - 1)]

# A board plus its pin count and the first four images (for the cover mosaic).
BOARD_SELECT = """
    SELECT b.id, b.user_id, b.title, b.description, b.share_token, b.mood_summary,
           b.created_at, b.updated_at,
           COUNT(p.id)::int AS pin_count,
           COALESCE(
               (ARRAY_AGG(p.image_url ORDER BY p.position, p.id) FILTER (WHERE p.id IS NOT NULL))[1:4],
               ARRAY[]::text[]
           ) AS cover_images
    FROM boards b
    LEFT JOIN pins p ON p.board_id = b.id
"""


def get_owned_board(conn: Connection, board_id: int, user: dict) -> dict:
    board = conn.execute(BOARD_SELECT + " WHERE b.id = %s GROUP BY b.id", (board_id,)).fetchone()
    if board is None:
        raise ApiError(404, "board_not_found", "Board not found.")
    if board["user_id"] != user["id"]:
        raise ApiError(403, "forbidden", "You don't have access to this board.")
    return board


def list_pins(conn: Connection, board_id: int) -> list[dict]:
    return conn.execute(
        "SELECT * FROM pins WHERE board_id = %s ORDER BY position, id", (board_id,)
    ).fetchall()


@router.get("", response_model=list[BoardOut])
def list_boards(user: dict = Depends(current_user), conn: Connection = Depends(get_conn)):
    return conn.execute(
        BOARD_SELECT + " WHERE b.user_id = %s GROUP BY b.id ORDER BY b.created_at DESC",
        (user["id"],),
    ).fetchall()


@router.post("", status_code=201, response_model=BoardOut)
def create_board(body: BoardIn, user: dict = Depends(current_user), conn: Connection = Depends(get_conn)):
    board = conn.execute(
        """INSERT INTO boards (user_id, title, description) VALUES (%s, %s, %s)
           RETURNING id, title, description, share_token, mood_summary, created_at, updated_at""",
        (user["id"], body.title, body.description),
    ).fetchone()
    return {**board, "pin_count": 0, "cover_images": []}


@router.get("/{board_id}", response_model=BoardDetailOut)
def get_board(board_id: BoardId, user: dict = Depends(current_user), conn: Connection = Depends(get_conn)):
    board = get_owned_board(conn, board_id, user)
    return {**board, "pins": list_pins(conn, board_id)}


@router.put("/{board_id}", response_model=BoardOut)
def update_board(
    board_id: BoardId, body: BoardIn, user: dict = Depends(current_user), conn: Connection = Depends(get_conn)
):
    get_owned_board(conn, board_id, user)
    conn.execute(
        "UPDATE boards SET title = %s, description = %s, updated_at = now() WHERE id = %s",
        (body.title, body.description, board_id),
    )
    return get_owned_board(conn, board_id, user)


@router.delete("/{board_id}", status_code=204)
def delete_board(board_id: BoardId, user: dict = Depends(current_user), conn: Connection = Depends(get_conn)):
    get_owned_board(conn, board_id, user)
    conn.execute("DELETE FROM boards WHERE id = %s", (board_id,))  # its pins go too (ON DELETE CASCADE)
    return Response(status_code=204)


@router.post("/{board_id}/pins", status_code=201, response_model=PinOut)
def create_pin(
    board_id: BoardId, body: PinIn, user: dict = Depends(current_user), conn: Connection = Depends(get_conn)
):
    get_owned_board(conn, board_id, user)

    already = conn.execute(
        "SELECT 1 FROM pins WHERE board_id = %s AND external_id = %s", (board_id, body.external_id)
    ).fetchone()
    if already:
        raise ApiError(409, "already_pinned", "This artwork is already on that board.")

    # The client only sends the artwork id. Title, artist and image come from
    # AIC itself, so nobody can save a pin with a made-up title or image URL.
    artwork = artic.get_artwork(body.external_id)
    if artwork is None:
        raise ApiError(404, "artwork_not_found", "That artwork wasn't found in the collection.")

    pin = conn.execute(
        """INSERT INTO pins (board_id, external_id, title, artist, date_display, image_url, alt_text, note, position)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s,
                   (SELECT COALESCE(MAX(position), -1) + 1 FROM pins WHERE board_id = %s))
           ON CONFLICT (board_id, external_id) DO NOTHING
           RETURNING *""",
        (
            board_id, artwork["id"], artwork["title"], artwork["artist"], artwork["date_display"],
            artwork["image_url"], artwork["alt_text"], body.note, board_id,
        ),
    ).fetchone()
    if pin is None:  # a second request for the same artwork won the race
        raise ApiError(409, "already_pinned", "This artwork is already on that board.")
    return pin
