"""Mood Board API: FastAPI app setup. Routes live in app/routers/."""

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from psycopg import Connection

from app import db
from app.config import settings
from app.db import get_conn
from app.errors import catch_unhandled, register_error_handlers
from app.routers import auth, boards, pins, public, search

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.check()
    db.open_pool(settings.database_url)
    yield
    db.close_pool()


app = FastAPI(title="Mood Board API", version="1.0.0", lifespan=lifespan)

# Order matters: the middleware added last runs first. CORS must wrap the
# crash handler so error responses still get CORS headers.
app.middleware("http")(catch_unhandled)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
    max_age=600,  # browsers may cache the preflight answer for 10 minutes
)
register_error_handlers(app)

app.include_router(auth.router)
app.include_router(boards.router)
app.include_router(pins.router)
app.include_router(search.router)
app.include_router(public.router)


@app.get("/", tags=["meta"])
def root():
    return {"name": "Mood Board API", "docs": "/docs"}


@app.get("/health", tags=["meta"])
def health(conn: Connection = Depends(get_conn)):
    # Touches the database so a scheduled ping also keeps Supabase from pausing.
    conn.execute("SELECT 1")
    return {"status": "ok"}
