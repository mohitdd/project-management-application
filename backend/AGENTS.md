# Backend context

This backend now contains Part 2-4 implementation for the Project Management MVP.

## Current stack

- FastAPI application in `backend/app/main.py`
- Static frontend serving from `backend/static_site` when present
- Fallback static HTML served at `/` from `backend/static/index.html`
- API health endpoint at `/api/health`
- Auth endpoints at `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/auth/google`, `/api/auth/config`
- Board endpoints at `/api/board` (GET/PUT)
- Python project metadata in `backend/pyproject.toml` (for `uv`-based install)

## Current behavior

- `GET /` serves exported Next.js static app when available.
- If exported frontend is absent, `GET /` returns the fallback hello page.
- `GET /api/health` returns `{ "status": "ok" }`.
- `POST /api/auth/login` validates hardcoded credentials (`user`/`password`) and sets an HTTP-only cookie session.
- `POST /api/auth/google` accepts a Google ID token (JWT), verifies it server-side using `google-auth`, and creates a session with the user's email as username.
- `GET /api/auth/config` returns `{ googleClientId: "<id>" | null }` so the frontend can discover whether Google sign-in is enabled at runtime.
- `GET /api/auth/me` returns the authenticated user for valid session cookie, else `401`.
- `POST /api/auth/logout` clears session and cookie.
- SQLite database is initialized automatically at startup/import if missing.
- `GET /api/board` returns the authenticated user's default board state.
- `PUT /api/board` validates and persists board JSON snapshot.

## Tests

- `backend/tests/test_app.py` validates:
	- health endpoint response
	- root route response
	- auth login success and cookie set
	- invalid credential rejection
	- protected endpoint unauthorized behavior
	- logout invalidation behavior
	- board read/write persistence flows
	- invalid board payload rejection
	- database file auto-creation path
	- Google login session creation and `/api/auth/me` returning email
	- Google login rejection for invalid tokens (401)
	- Google login 503 when `GOOGLE_CLIENT_ID` not configured
	- Google user board isolation from dummy user
	- `/api/auth/config` returning client ID or null
	- logout for Google sessions

## Notes

- Session storage remains in-memory for MVP stage.
- Board persistence uses SQLite (`backend/data/pm.db` by default, overridable via `PM_DB_PATH`).
- Google OAuth uses Google Identity Services (GIS) credential flow. The backend verifies JWT tokens using `google-auth` library. Google sign-in is optional — when `GOOGLE_CLIENT_ID` env var is not set, only dummy login is available.
- Each Google user (identified by email) gets their own isolated board via the existing `users` table.