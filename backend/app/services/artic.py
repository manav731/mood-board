"""Client for the Art Institute of Chicago public API (https://api.artic.edu/docs/).

The browser never calls this API directly: the frontend calls our /search, and
this module calls AIC, then trims each artwork down to the few fields we use.
"""

import math

import httpx

from app.config import settings
from app.errors import ApiError

DEFAULT_IIIF = "https://www.artic.edu/iiif/2"
FIELDS = "id,title,artist_title,artist_display,date_display,image_id,thumbnail"
MAX_RESULTS = 10_000  # AIC search cannot page past its first 10,000 hits

_client = httpx.Client(
    base_url=settings.aic_api_url,
    timeout=httpx.Timeout(8.0),
    # AIC asks for AIC-User-Agent; a plain User-Agent too, since the default
    # "python-httpx/x.y" looks like an anonymous bot to their firewall.
    headers={"AIC-User-Agent": settings.aic_user_agent, "User-Agent": settings.aic_user_agent},
)


class ArticUnavailable(ApiError):
    def __init__(self) -> None:
        super().__init__(502, "artwork_api_unavailable", "The art collection isn't responding right now. Try again in a moment.")


def image_url(image_id: str, width: int = 843, iiif_url: str = DEFAULT_IIIF) -> str:
    # IIIF Image API: {base}/{identifier}/{region}/{size}/{rotation}/{quality}.{format}
    # 843 is the width AIC recommends; 400 is used for thumbnails.
    return f"{iiif_url}/{image_id}/full/{width},/0/default.jpg"


def _artist(item: dict) -> str:
    if item.get("artist_title"):
        return item["artist_title"]
    # artist_display looks like "Claude Monet\nFrench, 1840-1926": keep the name line.
    display = (item.get("artist_display") or "").split("\n")[0].strip()
    return display or "Unknown artist"


def _trim(item: dict, iiif_url: str) -> dict:
    thumbnail = item.get("thumbnail") or {}
    return {
        "id": item["id"],
        "title": (item.get("title") or "Untitled").strip(),
        "artist": _artist(item),
        "date_display": item.get("date_display") or "",
        "image_url": image_url(item["image_id"], 843, iiif_url),
        "thumb_url": image_url(item["image_id"], 400, iiif_url),
        "alt_text": (thumbnail.get("alt_text") or "").strip(),
        "lqip": thumbnail.get("lqip"),
        "width": thumbnail.get("width"),
        "height": thumbnail.get("height"),
    }


def _get(path: str, params: dict) -> dict | None:
    """GET from AIC. Returns None on 404; raises ArticUnavailable on any other failure."""
    try:
        response = _client.get(path, params=params)
    except httpx.HTTPError:  # timeout, DNS failure, connection reset...
        raise ArticUnavailable()
    if response.status_code == 404:
        return None
    if response.status_code != 200:
        raise ArticUnavailable()
    try:
        return response.json()
    except ValueError:
        raise ArticUnavailable()


def search(query: str, page: int, limit: int) -> dict:
    # Only the plain parameters from AIC's documented example. Artworks
    # without an image are skipped below rather than filtered in the query.
    data = _get("/artworks/search", {"q": query, "fields": FIELDS, "page": page, "limit": limit}) or {}
    iiif_url = (data.get("config") or {}).get("iiif_url") or DEFAULT_IIIF
    items = [_trim(item, iiif_url) for item in data.get("data", []) if item.get("image_id")]
    total = min((data.get("pagination") or {}).get("total", 0), MAX_RESULTS)
    return {"items": items, "total": total, "total_pages": math.ceil(total / limit) if total else 0}


def get_artwork(artwork_id: int) -> dict | None:
    """One artwork by id, trimmed. None if AIC has no such artwork or it has no image."""
    data = _get(f"/artworks/{artwork_id}", {"fields": FIELDS})
    if not data or not (data.get("data") or {}).get("image_id"):
        return None
    iiif_url = (data.get("config") or {}).get("iiif_url") or DEFAULT_IIIF
    return _trim(data["data"], iiif_url)
