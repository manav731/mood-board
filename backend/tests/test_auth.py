from tests.conftest import register


def test_register_returns_token_and_lowercases_email(client):
    response = client.post("/auth/register", json={"email": "Mixed@Example.com", "password": "correct-horse-1"})
    assert response.status_code == 201
    body = response.json()
    assert body["token"]
    assert body["user"]["email"] == "mixed@example.com"
    assert "password_hash" not in body["user"]


def test_register_rejects_duplicate_email(client):
    register(client, "dup@example.com")
    response = client.post("/auth/register", json={"email": "DUP@example.com", "password": "correct-horse-1"})
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "email_taken"


def test_register_validates_input(client):
    response = client.post("/auth/register", json={"email": "not-an-email", "password": "short"})
    assert response.status_code == 400
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert {d["field"] for d in error["details"]} == {"email", "password"}


def test_password_is_stored_hashed(client):
    register(client, "hash@example.com", "correct-horse-1")
    import os

    import psycopg

    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        stored = conn.execute("SELECT password_hash FROM users WHERE email = 'hash@example.com'").fetchone()[0]
    assert stored != "correct-horse-1"
    assert stored.startswith("$2")  # bcrypt


def test_login_success_and_failure(client):
    register(client, "login@example.com", "correct-horse-1")
    ok = client.post("/auth/login", json={"email": "login@example.com", "password": "correct-horse-1"})
    assert ok.status_code == 200 and ok.json()["token"]

    wrong_password = client.post("/auth/login", json={"email": "login@example.com", "password": "nope-nope-1"})
    unknown_email = client.post("/auth/login", json={"email": "ghost@example.com", "password": "nope-nope-1"})
    assert wrong_password.status_code == unknown_email.status_code == 401
    # Same message either way, so the API doesn't reveal which emails exist.
    assert wrong_password.json() == unknown_email.json()


def test_protected_routes_need_a_valid_token(client):
    assert client.get("/boards").status_code == 401
    assert client.get("/boards", headers={"Authorization": "Bearer not-a-token"}).status_code == 401
    assert client.get("/search?q=cats").status_code == 401


def test_me_returns_current_user(client, alice):
    response = client.get("/auth/me", headers=alice)
    assert response.status_code == 200
    assert response.json()["email"] == "alice@example.com"
