-- Mood Board database schema (PostgreSQL).
-- Safe to run more than once: every statement uses IF NOT EXISTS.
-- Apply it with:  python -m app.migrate

CREATE TABLE IF NOT EXISTS users (
    id            BIGSERIAL PRIMARY KEY,
    email         TEXT        NOT NULL UNIQUE,          -- stored lower-case by the API
    password_hash TEXT        NOT NULL,                 -- bcrypt hash, never the password
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS boards (
    id           BIGSERIAL PRIMARY KEY,
    user_id      BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title        TEXT        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
    description  TEXT        NOT NULL DEFAULT '' CHECK (char_length(description) <= 280),
    share_token  TEXT        UNIQUE,                    -- NULL = not shared; set = public read-only link
    mood_summary TEXT,                                  -- last AI-written "curator's note"
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS boards_user_id_idx ON boards (user_id);

CREATE TABLE IF NOT EXISTS pins (
    id           BIGSERIAL PRIMARY KEY,
    board_id     BIGINT      NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    external_id  INTEGER     NOT NULL,                  -- artwork id in the Art Institute of Chicago API
    title        TEXT        NOT NULL,
    artist       TEXT        NOT NULL DEFAULT '',
    date_display TEXT        NOT NULL DEFAULT '',       -- e.g. "1942", shown on the wall label
    image_url    TEXT        NOT NULL,
    alt_text     TEXT        NOT NULL DEFAULT '',       -- AIC's image description, used as <img alt>
    note         TEXT        NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
    position     INTEGER     NOT NULL DEFAULT 0,        -- order on the board (drag to reorder)
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (board_id, external_id)                      -- same artwork can't be pinned twice to one board
);

-- Added after the first release: tiny blurred preview (data URI) shown while the
-- picture loads, or in its place if the picture can't be loaded.
ALTER TABLE pins ADD COLUMN IF NOT EXISTS lqip TEXT;

CREATE INDEX IF NOT EXISTS pins_board_position_idx ON pins (board_id, position);

-- Supabase exposes the public schema through its auto-generated Data API.
-- Turning on row level security with no policies closes that door: the API's
-- anon/authenticated roles see nothing, while our backend connects as the
-- table owner, which RLS does not apply to.
ALTER TABLE users  ENABLE ROW LEVEL SECURITY;
ALTER TABLE boards ENABLE ROW LEVEL SECURITY;
ALTER TABLE pins   ENABLE ROW LEVEL SECURITY;
