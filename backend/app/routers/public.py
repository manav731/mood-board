"""GET /public/boards/{token}: the read-only view behind a board's share link.
No login needed. Only boards whose owner turned sharing on can be read, and the
response leaves out ids, the owner and the token itself."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path
from psycopg import Connection

from app.db import get_conn
from app.errors import ApiError
from app.schemas import PublicBoardOut

router = APIRouter(prefix="/public", tags=["public"])

ShareToken = Annotated[str, Path(min_length=10, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")]


@router.get("/boards/{token}", response_model=PublicBoardOut)
def get_shared_board(token: ShareToken, conn: Connection = Depends(get_conn)):
    board = conn.execute(
        "SELECT id, title, description, mood_summary, created_at FROM boards WHERE share_token = %s",
        (token,),
    ).fetchone()
    if board is None:
        raise ApiError(404, "board_not_found", "This board isn't shared, or the link has been turned off.")
    pins = conn.execute(
        """SELECT title, artist, date_display, image_url, lqip, alt_text, note
           FROM pins WHERE board_id = %s ORDER BY position, id""",
        (board["id"],),
    ).fetchall()
    return {**board, "pin_count": len(pins), "pins": pins}
