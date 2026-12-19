def make_board(client, headers, title="Quiet interiors", description=""):
    response = client.post("/boards", json={"title": title, "description": description}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def pin(client, headers, board_id, external_id, note=""):
    return client.post(f"/boards/{board_id}/pins", json={"external_id": external_id, "note": note}, headers=headers)


def test_board_crud(client, alice):
    board = make_board(client, alice, "  Blue hour  ", "Night scenes")
    assert board["title"] == "Blue hour"  # trimmed
    assert board["pin_count"] == 0

    listed = client.get("/boards", headers=alice).json()
    assert [b["id"] for b in listed] == [board["id"]]

    updated = client.put(f"/boards/{board['id']}", json={"title": "Blue hour, revised"}, headers=alice)
    assert updated.status_code == 200
    assert updated.json()["title"] == "Blue hour, revised"
    assert updated.json()["description"] == ""

    assert client.delete(f"/boards/{board['id']}", headers=alice).status_code == 204
    assert client.get(f"/boards/{board['id']}", headers=alice).status_code == 404


def test_board_validation(client, alice):
    assert client.post("/boards", json={"title": "   "}, headers=alice).status_code == 400
    assert client.post("/boards", json={"title": "x" * 81}, headers=alice).status_code == 400
    assert client.post("/boards", json={}, headers=alice).status_code == 400
    assert client.get("/boards/abc", headers=alice).status_code == 400


def test_users_cannot_touch_each_others_boards(client, alice, bob):
    board = make_board(client, alice)
    url = f"/boards/{board['id']}"

    assert client.get(url, headers=bob).status_code == 403
    assert client.put(url, json={"title": "Mine now"}, headers=bob).status_code == 403
    assert client.delete(url, headers=bob).status_code == 403
    assert pin(client, bob, board["id"], 5).status_code == 403
    assert client.get("/boards", headers=bob).json() == []

    # Alice's board is untouched.
    assert client.get(url, headers=alice).json()["title"] == "Quiet interiors"


def test_missing_board_is_404(client, alice):
    response = client.get("/boards/123456", headers=alice)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "board_not_found"


def test_pin_lifecycle(client, alice):
    board = make_board(client, alice)

    created = pin(client, alice, board["id"], 42, "warm light")
    assert created.status_code == 201
    body = created.json()
    assert body["title"] == "Artwork 42"  # came from the (fake) art API, not the client
    assert body["note"] == "warm light"

    duplicate = pin(client, alice, board["id"], 42)
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "already_pinned"

    edited = client.patch(f"/pins/{body['id']}", json={"note": "  cooler than I thought  "}, headers=alice)
    assert edited.status_code == 200
    assert edited.json()["note"] == "cooler than I thought"

    detail = client.get(f"/boards/{board['id']}", headers=alice).json()
    assert detail["pin_count"] == 1
    assert [p["id"] for p in detail["pins"]] == [body["id"]]
    assert detail["cover_images"] == [body["image_url"]]

    assert client.delete(f"/pins/{body['id']}", headers=alice).status_code == 204
    assert client.get(f"/boards/{board['id']}", headers=alice).json()["pins"] == []


def test_pin_errors(client, alice, bob):
    board = make_board(client, alice)
    assert pin(client, alice, board["id"], 999_999).status_code == 404  # unknown artwork
    assert pin(client, alice, board["id"], -1).status_code == 400
    too_long = client.post(f"/boards/{board['id']}/pins", json={"external_id": 1, "note": "x" * 501}, headers=alice)
    assert too_long.status_code == 400

    mine = pin(client, alice, board["id"], 7).json()
    assert client.patch(f"/pins/{mine['id']}", json={"note": "hi"}, headers=bob).status_code == 403
    assert client.delete(f"/pins/{mine['id']}", headers=bob).status_code == 403
    assert client.delete("/pins/987654", headers=alice).status_code == 404


def test_same_artwork_can_go_on_two_boards(client, alice):
    first = make_board(client, alice, "One")
    second = make_board(client, alice, "Two")
    assert pin(client, alice, first["id"], 3).status_code == 201
    assert pin(client, alice, second["id"], 3).status_code == 201


def test_deleting_a_board_deletes_its_pins(client, alice):
    board = make_board(client, alice)
    created = pin(client, alice, board["id"], 11).json()
    client.delete(f"/boards/{board['id']}", headers=alice)
    assert client.patch(f"/pins/{created['id']}", json={"note": "x"}, headers=alice).status_code == 404


def test_search_marks_saved_artworks(client, alice, bob):
    board = make_board(client, alice)
    pin(client, alice, board["id"], 2)

    response = client.get("/search?q=cats&page=1&limit=4", headers=alice)
    assert response.status_code == 200
    body = response.json()
    assert body["pagination"] == {"page": 1, "limit": 4, "total": 30, "total_pages": 8}
    saved = {r["id"]: r["saved_in"] for r in body["results"]}
    assert saved[2] == [board["id"]]
    assert saved[1] == []

    # Bob sees no "saved" marks from Alice's boards.
    bob_view = client.get("/search?q=cats&limit=4", headers=bob).json()
    assert all(r["saved_in"] == [] for r in bob_view["results"])


def test_search_validation_and_upstream_failure(client, alice, monkeypatch):
    assert client.get("/search?q=", headers=alice).status_code == 400
    assert client.get("/search?q=%20%20", headers=alice).status_code == 400
    assert client.get("/search?q=cats&limit=500", headers=alice).status_code == 400
    assert client.get("/search?q=cats&page=0", headers=alice).status_code == 400
    assert client.get("/search?q=cats&page=900&limit=12", headers=alice).status_code == 400

    from app.services import artic

    def broken(*_):
        raise artic.ArticUnavailable()

    monkeypatch.setattr(artic, "search", broken)
    response = client.get("/search?q=cats", headers=alice)
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "artwork_api_unavailable"
