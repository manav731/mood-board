"""The Art Institute client itself, with only the network call replaced."""

import pytest

from app.services import pictures


@pytest.fixture
def client_module(monkeypatch):
    import app.services.artic as artic

    monkeypatch.undo()  # drop the automatic fake from conftest: test the real functions here
    monkeypatch.setattr(pictures, "_INDEX", {"by_id": {}, "by_accession": {}})  # not the real data file
    artic._cache.clear()
    return artic


def fake_get(calls, total=200):
    def _get(path, params):
        calls.append(params)
        start = (params["page"] - 1) * params["limit"]
        items = [
            {"id": i, "title": f"Art {i}", "image_id": f"img{i}", "main_reference_number": f"1900.{i}"}
            for i in range(start, min(start + params["limit"], total))
        ]
        return {"data": items, "pagination": {"total": total}}

    return _get


def test_pictures_come_first_and_no_result_is_lost(client_module, monkeypatch):
    calls = []
    monkeypatch.setattr(client_module, "_get", fake_get(calls))
    monkeypatch.setattr(pictures, "_INDEX", {"by_id": {"50": "Fifty.jpg"}, "by_accession": {"1900.70": "Seventy é.jpg"}})

    first = client_module.search("night", 1, 12)
    assert [a["id"] for a in first["items"][:3]] == [50, 70, 0]
    assert first["items"][1]["image_url"].endswith("Special:FilePath/Seventy%20%C3%A9.jpg?width=960")
    assert first["total_pages"] == 17

    seen = [a["id"] for page in range(1, 18) for a in client_module.search("night", page, 12)["items"]]
    assert sorted(seen) == list(range(200))
    assert len(calls) == 3  # 17 pages, only three calls to AIC


def test_never_pages_past_what_aic_allows(client_module, monkeypatch):
    calls = []
    monkeypatch.setattr(client_module, "_get", fake_get(calls, total=50_000))
    last = client_module.search("art", 1, 12)["total_pages"]
    assert client_module.search("art", last, 12)["items"]
    assert max(c["page"] * c["limit"] for c in calls) <= 10_000
    assert client_module.search("art", last + 1, 12)["items"] == []


def test_artwork_without_any_picture(client_module, monkeypatch):
    monkeypatch.setattr(client_module, "_get", lambda *_: {"data": {"id": 9, "title": None, "image_id": None}})
    art = client_module.get_artwork(9)
    assert art["title"] == "Untitled" and art["image_url"] == ""
