"""GET /search: our wrapper around the Art Institute of Chicago search API."""

from fastapi import APIRouter, Depends, Query
from psycopg import Connection

from app.db import get_conn
from app.errors import ApiError
from app.schemas import SearchOut
from app.security import current_user
from app.services import artic

router = APIRouter(tags=["search"])


@router.get("/search", response_model=SearchOut)
def search(
    q: str = Query(min_length=1, max_length=100, description="What to search for"),
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=24, description="Results per page (max 24)"),
    user: dict = Depends(current_user),
    conn: Connection = Depends(get_conn),
):
    q = q.strip()
    if not q:
        raise ApiError(400, "validation_error", "q: Type something to search for")
    if (page - 1) * limit >= artic.MAX_RESULTS:
        raise ApiError(400, "page_out_of_range", "That page is past the end of the results.")

    found = artic.search(q, page, limit)

    # Mark results the user has already saved, so the UI can show "Saved".
    ids = [item["id"] for item in found["items"]]
    saved_rows = conn.execute(
        """SELECT p.external_id, ARRAY_AGG(p.board_id ORDER BY p.board_id) AS board_ids
           FROM pins p JOIN boards b ON b.id = p.board_id
           WHERE b.user_id = %s AND p.external_id = ANY(%s)
           GROUP BY p.external_id""",
        (user["id"], ids),
    ).fetchall() if ids else []
    saved = {row["external_id"]: row["board_ids"] for row in saved_rows}

    return {
        "query": q,
        "results": [{**item, "saved_in": saved.get(item["id"], [])} for item in found["items"]],
        "pagination": {
            "page": page,
            "limit": limit,
            "total": found["total"],
            "total_pages": found["total_pages"],
        },
    }
