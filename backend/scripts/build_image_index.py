"""Build app/data/commons_images.json: which Art Institute artworks have a free
picture on Wikimedia Commons.

The Art Institute's search API works, but its image server puts a Cloudflare
check in front of pictures shown on other websites. Commons hosts copies of many
of the same artworks and allows them to be embedded, so we match by:
  1. Wikidata property P4610, the Art Institute's own artwork id
  2. the accession number in Commons file names
     ("... - 1954.326 - Art Institute of Chicago.jpg")

Run from the backend folder:  python scripts/build_image_index.py
"""

import json
import re
from pathlib import Path
from urllib.parse import unquote

import httpx

OUT = Path(__file__).resolve().parent.parent / "app" / "data" / "commons_images.json"
HEADERS = {"User-Agent": "mood-board-assessment/1.0 (https://github.com/manav731/mood-board)"}
SPARQL = "SELECT ?id ?img WHERE { ?item wdt:P4610 ?id; wdt:P18 ?img. }"
FILE_NAME = re.compile(r"^File:.* - (\d{4}\.[\w.\-]+) - Art Institute of Chicago\.(?:jpe?g|png)$", re.I)


def from_wikidata(client: httpx.Client) -> dict[str, str]:
    response = client.get("https://query.wikidata.org/sparql", params={"query": SPARQL, "format": "json"})
    response.raise_for_status()
    found: dict[str, str] = {}
    for row in response.json()["results"]["bindings"]:
        name = unquote(row["img"]["value"].rsplit("/", 1)[1])
        if name.lower().endswith((".jpg", ".jpeg", ".png")):
            found.setdefault(row["id"]["value"], name)
    return found


def from_commons(client: httpx.Client) -> dict[str, str]:
    found: dict[str, str] = {}
    params = {
        "action": "query", "format": "json", "list": "search", "srnamespace": 6, "srlimit": 500,
        "srsearch": 'intitle:"Art Institute of Chicago"', "srprop": "", "sroffset": 0,
    }
    while True:
        response = client.get("https://commons.wikimedia.org/w/api.php", params=params)
        response.raise_for_status()
        data = response.json()
        for hit in data["query"]["search"]:
            match = FILE_NAME.match(hit["title"])
            if match:
                found.setdefault(match.group(1), hit["title"].removeprefix("File:"))
        if "continue" not in data:
            return found
        params["sroffset"] = data["continue"]["sroffset"]


def main() -> None:
    with httpx.Client(headers=HEADERS, timeout=90, follow_redirects=True) as client:
        index = {"by_id": from_wikidata(client), "by_accession": from_commons(client)}
    OUT.write_text(json.dumps(index, ensure_ascii=False, indent=0, sort_keys=True) + "\n", encoding="utf-8")
    print({key: len(value) for key, value in index.items()})


if __name__ == "__main__":
    main()
