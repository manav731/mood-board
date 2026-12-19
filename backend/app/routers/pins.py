"""Pins: edit a pin's note, remove a pin. (Creating a pin lives in boards.py,
because a pin is always created on a board: POST /boards/{id}/pins.)"""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Response
from psycopg import Connection

from app.db import get_conn
from app.errors import ApiError
from app.schemas import PinOut, PinUpdate
from app.security import current_user

router = APIRouter(prefix="/pins", tags=["pins"])

PinId = Annotated[int, Path(gt=0, le=2**63 - 1)]


def get_owned_pin(conn: Connection, pin_id: int, user: dict) -> dict:
    # A pin belongs to whoever owns its board.
    pin = conn.execute(
        "SELECT p.*, b.user_id FROM pins p JOIN boards b ON b.id = p.board_id WHERE p.id = %s",
        (pin_id,),
    ).fetchone()
    if pin is None:
        raise ApiError(404, "pin_not_found", "Pin not found.")
    if pin["user_id"] != user["id"]:
        raise ApiError(403, "forbidden", "You don't have access to this pin.")
    return pin


@router.patch("/{pin_id}", response_model=PinOut)
def update_pin(pin_id: PinId, body: PinUpdate, user: dict = Depends(current_user), conn: Connection = Depends(get_conn)):
    get_owned_pin(conn, pin_id, user)
    return conn.execute(
        "UPDATE pins SET note = %s WHERE id = %s RETURNING *", (body.note, pin_id)
    ).fetchone()


@router.delete("/{pin_id}", status_code=204)
def delete_pin(pin_id: PinId, user: dict = Depends(current_user), conn: Connection = Depends(get_conn)):
    get_owned_pin(conn, pin_id, user)
    conn.execute("DELETE FROM pins WHERE id = %s", (pin_id,))
    return Response(status_code=204)
