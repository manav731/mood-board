"""Share links, drag-to-reorder and the AI mood summary."""

from tests.test_boards_and_pins import make_board, pin


def board_with_pins(client, headers, count=3):
    board = make_board(client, headers)
    pins = [pin(client, headers, board["id"], 100 + i).json() for i in range(count)]
    return board, pins


def test_reorder_pins(client, alice):
    board, pins = board_with_pins(client, alice)
    new_order = [pins[2]["id"], pins[0]["id"], pins[1]["id"]]

    response = client.put(f"/boards/{board['id']}/pins/order", json={"pin_ids": new_order}, headers=alice)
    assert response.status_code == 200
    assert [p["id"] for p in response.json()] == new_order

    detail = client.get(f"/boards/{board['id']}", headers=alice).json()
    assert [p["id"] for p in detail["pins"]] == new_order
    assert [p["position"] for p in detail["pins"]] == [0, 1, 2]

    # New pins land at the end.
    added = pin(client, alice, board["id"], 555).json()
    assert added["position"] == 3


def test_reorder_rejects_incomplete_or_foreign_ids(client, alice, bob):
    board, pins = board_with_pins(client, alice)
    url = f"/boards/{board['id']}/pins/order"
    ids = [p["id"] for p in pins]

    assert client.put(url, json={"pin_ids": ids[:2]}, headers=alice).status_code == 400
    assert client.put(url, json={"pin_ids": ids + [ids[0]]}, headers=alice).status_code == 400
    other, other_pins = board_with_pins(client, alice, 1)
    assert client.put(url, json={"pin_ids": ids[:2] + [other_pins[0]["id"]]}, headers=alice).status_code == 400
    assert client.put(url, json={"pin_ids": ids}, headers=bob).status_code == 403


def test_share_link_lifecycle(client, alice, bob):
    board, _ = board_with_pins(client, alice, 2)
    client.patch(f"/pins/{_[0]['id']}", json={"note": "the colour of this sky"}, headers=alice)

    shared = client.post(f"/boards/{board['id']}/share", headers=alice)
    assert shared.status_code == 200
    token = shared.json()["share_token"]
    assert len(token) >= 20
    # Asking again returns the same link rather than breaking the old one.
    assert client.post(f"/boards/{board['id']}/share", headers=alice).json()["share_token"] == token

    public = client.get(f"/public/boards/{token}")  # no Authorization header
    assert public.status_code == 200
    body = public.json()
    assert body["title"] == board["title"]
    assert body["pin_count"] == 2
    assert body["pins"][0]["note"] == "the colour of this sky"
    assert "id" not in body and "user_id" not in body and "share_token" not in body

    assert client.post(f"/boards/{board['id']}/share", headers=bob).status_code == 403

    assert client.delete(f"/boards/{board['id']}/share", headers=alice).status_code == 204
    assert client.get(f"/public/boards/{token}").status_code == 404


def test_public_route_rejects_junk_tokens(client):
    assert client.get("/public/boards/short").status_code == 400
    assert client.get("/public/boards/" + "a" * 30).status_code == 404


def test_mood_summary(client, alice, bob, monkeypatch):
    from app.services import mood

    board, _ = board_with_pins(client, alice, 1)
    url = f"/boards/{board['id']}/mood"
    assert client.post(url, headers=alice).status_code == 400  # needs two pins

    pin(client, alice, board["id"], 777)
    # Without a Groq key the server says so clearly instead of crashing.
    not_configured = client.post(url, headers=alice)
    assert not_configured.status_code == 503
    assert not_configured.json()["error"]["code"] == "ai_not_configured"

    seen = {}

    def fake_summary(title, pins):
        seen["count"] = len(pins)
        return "Hushed rooms and low northern light."

    monkeypatch.setattr(mood, "write_summary", fake_summary)
    response = client.post(url, headers=alice)
    assert response.status_code == 200
    assert response.json()["mood_summary"] == "Hushed rooms and low northern light."
    assert seen["count"] == 2
    assert client.get(f"/boards/{board['id']}", headers=alice).json()["mood_summary"].startswith("Hushed")
    assert client.post(url, headers=bob).status_code == 403
