"""Client for the Art Institute of Chicago public API (https://api.artic.edu/docs/).

The browser never calls this API directly: the frontend calls our /search, and
this module calls AIC, then trims each artwork down to the few fields we use.
"""

import math
import time

import httpx

from app.config import settings
from app.errors import ApiError
from app.services import pictures

DEFAULT_IIIF = "https://www.artic.edu/iiif/2"
FIELDS = "id,title,artist_title,artist_display,date_display,image_id,main_reference_number,thumbnail"
MAX_RESULTS = 10_000  # AIC search cannot page past its first 10,000 hits
BLOCK = 96  # how many results we fetch from AIC at once (their maximum is 100)
CACHE_SECONDS = 600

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
    file_name = pictures.commons_file(item["id"], item.get("main_reference_number"))
    if file_name:
        full, thumb = pictures.commons_url(file_name, 960), pictures.commons_url(file_name, 500)
    elif item.get("image_id"):
        full, thumb = image_url(item["image_id"], 843, iiif_url), image_url(item["image_id"], 400, iiif_url)
    else:
        full = thumb = ""  # the museum has no picture of this artwork
    return {
        "id": item["id"],
        "title": (item.get("title") or "Untitled").strip(),
        "artist": _artist(item),
        "date_display": item.get("date_display") or "",
        "image_url": full,
        "thumb_url": thumb,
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


_cache: dict[tuple, tuple[float, dict]] = {}  # (query, page, size) -> (expiry time, block)


def _picture_rank(item: dict) -> int:
    if "commons.wikimedia.org" in item["image_url"]:
        return 0
    return 1 if item["image_url"] else 2


def _get_block(query: str, number: int, size: int) -> dict:
    """One block of AIC results, best pictures first. Remembered for ten minutes."""
    key = (query.lower(), number, size)
    cached = _cache.get(key)
    if cached and cached[0] > time.monotonic():
        return cached[1]

    data = _get("/artworks/search", {"q": query, "fields": FIELDS, "page": number, "limit": size}) or {}
    iiif_url = (data.get("config") or {}).get("iiif_url") or DEFAULT_IIIF
    items = [_trim(item, iiif_url) for item in data.get("data", [])]
    # sorted() is stable, so AIC's relevance order is kept within each group.
    block = {
        "items": sorted(items, key=_picture_rank),
        "total": (data.get("pagination") or {}).get("total", 0),
    }
    if len(_cache) >= 200:
        _cache.clear()
    _cache[key] = (time.monotonic() + CACHE_SECONDS, block)
    return block


def search(query: str, page: int, limit: int) -> dict:
    """Our pages are slices of a bigger AIC block, so that artworks with a
    reliable picture can come first without repeating or losing any results."""
    size = BLOCK // limit * limit  # a whole number of our pages
    start = (page - 1) * limit
    reachable = MAX_RESULTS // size * size
    if start >= reachable:
        return {"items": [], "total": MAX_RESULTS, "total_pages": reachable // limit}

    block = _get_block(query, start // size + 1, size)
    offset = start % size
    return {
        "items": block["items"][offset : offset + limit],
        "total": min(block["total"], MAX_RESULTS),
        "total_pages": math.ceil(min(block["total"], reachable) / limit),
    }


def get_artwork(artwork_id: int) -> dict | None:
    """One artwork by id, trimmed. None if AIC has no such artwork."""
    data = _get(f"/artworks/{artwork_id}", {"fields": FIELDS})
    if not data or not data.get("data"):
        return None
    iiif_url = (data.get("config") or {}).get("iiif_url") or DEFAULT_IIIF
    return _trim(data["data"], iiif_url)
