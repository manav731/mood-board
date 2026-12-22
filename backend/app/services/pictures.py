"""Finds a Wikimedia Commons picture for an Art Institute artwork.

Why: the Art Institute's image server (www.artic.edu/iiif) currently answers
other websites with a Cloudflare check, so its pictures fail to load in our app.
commons_images.json maps artworks to free copies on Commons. It is built by
scripts/build_image_index.py and read once at startup, so this adds no network call.
"""

import json
from pathlib import Path
from urllib.parse import quote

_INDEX = json.loads((Path(__file__).parent.parent / "data" / "commons_images.json").read_text(encoding="utf-8"))


def commons_file(artwork_id: int, accession: str | None) -> str | None:
    return _INDEX["by_id"].get(str(artwork_id)) or _INDEX["by_accession"].get(accession or "")


def commons_url(file_name: str, width: int = 960) -> str:
    # 960 and 500 are standard Wikimedia thumbnail widths, so they are already cached there.
    return f"https://commons.wikimedia.org/wiki/Special:FilePath/{quote(file_name, safe='')}?width={width}"
