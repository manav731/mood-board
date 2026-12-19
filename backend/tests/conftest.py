"""Test setup: a real PostgreSQL test database, wiped before each test.

Run from the backend folder:
    TEST_DATABASE_URL=postgresql://postgres@localhost:5432/moodboard_test pytest
"""

import os

os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL", "postgresql://postgres@localhost:5432/moodboard_test"
)
os.environ.setdefault("JWT_SECRET", "test-secret-test-secret-test-secret-test-secret")
os.environ.setdefault("BCRYPT_ROUNDS", "4")  # fast hashing in tests only
os.environ["GROQ_API_KEY"] = ""

import itertools

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import migrate
from app.main import app
from app.services import artic

_counter = itertools.count(1)


@pytest.fixture(scope="session", autouse=True)
def schema():
    with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True) as conn:
        conn.execute("DROP TABLE IF EXISTS pins, boards, users CASCADE")
    migrate.main()


@pytest.fixture(autouse=True)
def clean_db():
    with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True) as conn:
        conn.execute("TRUNCATE pins, boards, users RESTART IDENTITY CASCADE")


@pytest.fixture(autouse=True)
def fake_artic(monkeypatch):
    """Replace the real Art Institute API with predictable fake artworks."""

    def make(artwork_id: int) -> dict:
        return {
            "id": artwork_id,
            "title": f"Artwork {artwork_id}",
            "artist": "Test Artist",
            "date_display": "1900",
            "image_url": f"https://www.artic.edu/iiif/2/img{artwork_id}/full/843,/0/default.jpg",
            "thumb_url": f"https://www.artic.edu/iiif/2/img{artwork_id}/full/400,/0/default.jpg",
            "alt_text": "A test image.",
            "lqip": None,
            "width": 100,
            "height": 120,
        }

    def fake_search(query, page, limit):
        start = (page - 1) * limit + 1
        return {"items": [make(i) for i in range(start, start + limit)], "total": 30, "total_pages": -(-30 // limit)}

    def fake_get_artwork(artwork_id):
        return None if artwork_id == 999_999 else make(artwork_id)

    monkeypatch.setattr(artic, "search", fake_search)
    monkeypatch.setattr(artic, "get_artwork", fake_get_artwork)


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:  # "with" runs startup, which opens the DB pool
        yield test_client


def register(client, email=None, password="correct-horse-1"):
    email = email or f"user{next(_counter)}@example.com"
    response = client.post("/auth/register", json={"email": email, "password": password})
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['token']}"}


@pytest.fixture
def alice(client):
    return register(client, "alice@example.com")


@pytest.fixture
def bob(client):
    return register(client, "bob@example.com")
