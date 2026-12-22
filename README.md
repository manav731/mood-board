# Mood Board

A small full stack app for creative teams. You sign in, search the Art Institute of Chicago's public collection, save artworks as pins onto your own boards, and manage those boards.

| | |
|---|---|
| Live app | https://manav-mood-board.vercel.app |
| API base URL | https://manav-mood-board-api.onrender.com (interactive docs at [`/docs`](https://manav-mood-board-api.onrender.com/docs)) |
| Demo login | in the submission email |
| Shared board (no login) | https://manav-mood-board.vercel.app/s/snui6Bb7N3kyRe5hRHVAxg |

> The API runs on Render's free tier, which sleeps after 15 minutes without traffic. A scheduled GitHub Action pings it every 10 minutes to keep it awake, but if a request does hit a sleeping server it can take up to a minute; the app tells you when that's happening.

## What it does

**Core (from the brief)**
- Register, log in and log out. Passwords are hashed with bcrypt; sessions are JWTs.
- Boards: create, rename, describe and delete. Pins: save, add or edit a note, remove.
- A user can only see and change their own boards and pins. Someone else's board returns 403.
- Search the Art Institute of Chicago collection through our backend, 12 results a page, with loading, empty and error states.
- Every change (saving, removing, editing a note, reordering) updates the screen without a page reload.
- Responsive from phone to desktop.

**Extras**
- **Drag to reorder pins.** Works with a mouse, a finger, or the keyboard (focus a grip, Space, arrow keys, Space). The order is saved in the database.
- **Public share link.** The owner can switch on a read-only link for a board and switch it off again, which kills the old link.
- **AI wall text.** A two-to-three sentence description of a board's mood, written by an LLM on Groq from the artworks' titles, artists, dates, AIC's image descriptions and the team's notes. It's labelled as AI-written.
- **API tests** (pytest, 25 tests against a real Postgres) and a GitHub Actions workflow that runs them and builds the frontend on every push.

## Architecture

```mermaid
flowchart LR
    B["Browser<br/>React + Vite on Vercel"] -- "JSON + Bearer token" --> A["FastAPI on Render"]
    A -- "SQL (psycopg)" --> D[("PostgreSQL<br/>on Supabase")]
    A -- "search, artwork lookup" --> C["Art Institute of Chicago API"]
    A -- "mood summary" --> G["Groq LLM API"]
    B -. "pictures only" .-> I["Wikimedia Commons"]
```

- The **frontend** is a single-page React app. It only talks to our API. Pictures are the one thing it loads from elsewhere: Wikimedia Commons, or the Art Institute's image server if Commons has no copy.
- The **API** is FastAPI. It checks the token, validates input with Pydantic, runs plain SQL against Postgres, and calls the Art Institute and Groq on the browser's behalf.
- The **database** is Postgres on Supabase. We don't use Supabase's client libraries or auth: the API connects to it like any Postgres server.

```
backend/
  schema.sql            tables, constraints, indexes (the migration)
  app/main.py           app setup: CORS, error handlers, routers
  app/routers/          auth, boards (+ pins create, reorder, share, mood), pins, search, public
  app/services/         artic.py (Art Institute client), mood.py (Groq)
  app/security.py       bcrypt hashing, JWT create/verify, current_user dependency
  app/errors.py         one JSON error shape for everything
  app/seed.py           demo account with sample boards
  tests/                pytest suite
frontend/
  src/lib/              api.js (fetch wrapper), auth.jsx (token + user), toast.jsx
  src/pages/            login/register, boards, board, search, shared board
  src/components/       pin card, save-to-board menu, wall text, share panel...
```

## Run it locally

**Windows shortcut:** run `powershell -ExecutionPolicy Bypass -File .\run-local.ps1` in the project folder. It installs everything, asks once for a database URL, creates the tables and opens the app. The manual steps for any system:

You need Python 3.12+, Node 20+ and PostgreSQL 14+.

**1. Database**
```bash
createdb moodboard
```

**2. Backend** (terminal 1)
```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # then edit DATABASE_URL and JWT_SECRET
python -m app.migrate              # creates the tables
uvicorn app.main:app --reload --port 8000
```
API docs are at http://localhost:8000/docs.

**3. Frontend** (terminal 2)
```bash
cd frontend
npm install
cp .env.example .env.local         # VITE_API_URL=http://localhost:8000
npm run dev
```
Open http://localhost:5173 and create an account.

**4. Optional**
- AI wall text: put a Groq key in `GROQ_API_KEY` in `backend/.env`.
- Demo data: set `DEMO_EMAIL` and `DEMO_PASSWORD` in `backend/.env`, then run `python -m app.seed`.

**Tests** (this wipes the test database before every test, so never point it at real data)
```bash
createdb moodboard_test
cd backend
pip install pytest
TEST_DATABASE_URL=postgresql://localhost:5432/moodboard_test pytest
```
The tests replace the Art Institute API and Groq with fakes, so they run offline.

## API

All endpoints except register, login, `/public/...` and `/health` need `Authorization: Bearer <token>`.

| Method and path | What it does | Success |
|---|---|---|
| `POST /auth/register` | Create an account. Body `{email, password}` | 201 `{token, user}` |
| `POST /auth/login` | Log in | 200 `{token, user}` |
| `GET /auth/me` | The signed-in user | 200 |
| `GET /boards` | Your boards, newest first, with pin counts and cover images | 200 |
| `POST /boards` | Create a board. Body `{title, description?}` | 201 |
| `GET /boards/{id}` | One board with its pins, in order | 200 |
| `PUT /boards/{id}` | Replace title and description | 200 |
| `DELETE /boards/{id}` | Delete a board and its pins | 204 |
| `POST /boards/{id}/pins` | Save an artwork. Body `{external_id, note?}` | 201 |
| `PUT /boards/{id}/pins/order` | Reorder. Body `{pin_ids: [...]}`, every pin exactly once | 200 |
| `POST /boards/{id}/share` | Turn on the public link | 200 `{share_token}` |
| `DELETE /boards/{id}/share` | Turn it off | 204 |
| `POST /boards/{id}/mood` | Write the AI wall text (needs 2+ pins) | 200 `{mood_summary}` |
| `PATCH /pins/{id}` | Edit a pin's note. Body `{note}` | 200 |
| `DELETE /pins/{id}` | Remove a pin | 204 |
| `GET /search?q=&page=&limit=` | Search the collection (limit 1 to 24, default 12) | 200 |
| `GET /public/boards/{token}` | Read-only shared board, no login | 200 |
| `GET /health` | Liveness check (touches the database) | 200 |

**Errors** always look like this:
```json
{ "error": { "code": "validation_error", "message": "title: String should have at least 1 character",
             "details": [{ "field": "title", "message": "String should have at least 1 character" }] } }
```
| Status | When |
|---|---|
| 400 | Invalid input (FastAPI's default 422 is turned into 400), bad reorder list, page out of range |
| 401 | No token, bad token, expired token, wrong email or password |
| 403 | The board or pin exists but belongs to someone else |
| 404 | No such board, pin, artwork or share link |
| 409 | Email already registered, artwork already on that board |
| 502 | The Art Institute or Groq didn't answer properly |
| 503 | AI wall text requested but no Groq key is configured |

## Data model

```
users   id, email (unique), password_hash, created_at
boards  id, user_id -> users, title, description, share_token (unique, nullable),
        mood_summary, created_at, updated_at
pins    id, board_id -> boards, external_id, title, artist, date_display, image_url,
        lqip, alt_text, note, position, created_at      UNIQUE (board_id, external_id)
```
Foreign keys use `ON DELETE CASCADE`, so deleting a board removes its pins. CHECK constraints repeat the length limits from the API, so bad data can't get in even by another route.

**Changes from the suggested model, and why**
- `pins.position`: needed to store the drag-to-reorder order.
- `pins.date_display`: shown on the wall label under each artwork.
- `pins.alt_text`: the Art Institute's own description of each image, used as the `alt` text for screen readers and fed to the AI summary.
- `pins.lqip`: the museum's tiny blurred preview, shown while a picture loads or if it can't.
- `boards.share_token`: null means private; a random 128-bit token means the public link is on.
- `boards.mood_summary`, `boards.updated_at`: the saved AI wall text, and when the board was last edited.
- Row level security is switched on for all three tables. Supabase publishes the `public` schema through its auto-generated Data API; with RLS on and no policies, that API can't read anything, while our backend, which connects as the table owner, isn't affected.

## Key decisions and trade-offs

- **Plain SQL with psycopg instead of an ORM.** Every query is visible in the route that runs it, and the tricky ones (cover images with `ARRAY_AGG ... FILTER`, reordering a whole board in one `UPDATE ... FROM unnest(...) WITH ORDINALITY`) are easier to read as SQL. The cost is no automatic migrations: `schema.sql` is idempotent and applied by `python -m app.migrate`. With more tables I'd move to Alembic.
- **403, not 404, for someone else's board.** The brief lists 403 and it makes the authorisation rule obvious when testing. The trade-off is that it confirms a board id exists. Ids are sequential, so a stricter app would return 404 for both cases or use random ids.
- **JWT in an `Authorization` header, stored in `localStorage`.** The frontend (vercel.app) and API (onrender.com) are on different sites, and browsers increasingly block cookies across sites, so an httpOnly cookie would need a custom domain or a proxy. The risk with `localStorage` is XSS, so the app never renders HTML from data (React escapes everything, no `dangerouslySetInnerHTML`) and tokens expire after 24 hours. Logging out deletes the token in the browser; there's no server-side revocation list.
- **The server fetches artwork details when you save a pin.** The browser sends only the artwork id. Title and artist come from the Art Institute and the image URL is chosen by our server, so nobody can store a fake title or point `image_url` at another site.
- **Search needs a login** and is capped at 24 results a page. That protects our share of the Art Institute's 60 requests a minute, lets the results show which boards already hold each artwork, and respects their 10,000-result paging limit. Results are fetched in blocks of 96, sorted so artworks with a reliable picture come first, and kept in memory for ten minutes, so paging rarely costs another call.
- **Pictures come from Wikimedia Commons.** The Art Institute's API works, but its image server (`www.artic.edu/iiif`) currently answers other websites with a Cloudflare check, so its pictures fail to load. Some projects get around that by faking a `Referer` header from artic.edu; I chose not to bypass their check. Instead `scripts/build_image_index.py` matches artworks to copies on Commons, by Wikidata's Art Institute id (P4610) or by accession number, and saves the result as a JSON file the API reads at startup. It covers a few thousand works. For the rest we still try the museum's picture, then fall back to the small blurred preview its API provides.
- **Login doesn't leak which emails exist.** A wrong email and a wrong password return the same message and take the same time, because a dummy bcrypt check runs when the email isn't found. Registration does say an email is taken; that's needed for the form to be usable.
- **Optimistic where it's safe.** Reordering and removing update the screen at once and roll back with a message if the server refuses. Saving a note waits for the server instead, so if it fails the text you typed is still in the box.
- **Accessibility as part of the core.** Labels on every field, field-level errors, visible focus, keyboard reordering with spoken announcements, real alt text, and reduced motion respected.
- **Free hosting quirks.** Render sleeps when idle and free Supabase projects pause after about a week. A scheduled GitHub Action (`keep-alive.yml`) calls `/health` (which runs a database query) every 10 minutes, and the UI explains slow first loads. GitHub can delay scheduled runs, so this keeps things warm most of the time rather than guaranteeing it.
- **Design.** It's meant to look like a gallery wall rather than a dashboard: artworks hang on pale mats with museum-style wall labels (titles in italics, as in art-history writing), and the AI summary is presented as the board's wall text.

## Not finished, and what I'd do next

- Rate limiting on login and register (e.g. per-IP and per-email limits) to slow down password guessing.
- Token revocation and refresh tokens, or httpOnly cookies behind a custom domain.
- A shared cache (e.g. Redis) for search results. Today's cache lives in one server's memory.
- Frontend tests (React Testing Library for the board page; Playwright for the main flow).
- Tags on pins and filtering by tag.
- Alembic migrations once the schema starts changing.
- A Dockerfile and docker-compose for one-command local setup.

## AI tools used

I built this with Claude (Anthropic's AI assistant) as a pair programmer. I chose the stack, the design direction and which extras to build, and Claude wrote most of the first drafts of the backend, frontend, tests, deployment config and this README to those decisions. I reviewed the code, ran the tests and clicked through the full flow, and I can explain and change any part of it.

Inside the app, the AI wall text feature uses OpenAI's open-weight gpt-oss-120b model through Groq's API (Groq retired Llama 3.3 70B in August 2026). The model is set by `GROQ_MODEL`.
