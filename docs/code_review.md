# Code Review Report

Date: 2026-03-15
Scope: Full repository (backend, frontend, infrastructure, tests)

## How to read this report

Each finding is tagged with a severity and an action type:

- **Severity**: CRITICAL > HIGH > MEDIUM > LOW
- **Action**: FIX (must change code), IMPROVE (should change), CONSIDER (optional/future), NOTE (awareness only)

Findings that are known MVP limitations (documented in AGENTS.md or PLAN.md) are marked as such. They are included for completeness but do not require immediate action.

---

## 1. Backend

### 1.1 No session expiration (HIGH / FIX)

**File:** `backend/app/main.py:99`

Sessions live in memory forever until logout or server restart. There is no TTL, no cleanup, and no cap on session count.

```python
sessions: dict[str, SessionRecord] = {}
```

A leaked or stolen session token is valid indefinitely.

**Action:** Add a `created_at` timestamp to each session record and reject sessions older than a threshold (e.g. 24 hours). Add a periodic cleanup or check-on-access pattern.

### 1.2 No max_age on session cookie (MEDIUM / FIX)

**File:** `backend/app/main.py:419-426`

`set_cookie()` call does not include `max_age`. The browser keeps the cookie until it is closed (session cookie). Combined with 1.1, this means sessions on persistent browsers effectively never expire.

**Action:** Add `max_age=86400` (or similar) to `set_cookie()`.

### 1.3 delete_cookie parameters do not match set_cookie (LOW / FIX)

**File:** `backend/app/main.py:437`

```python
response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
```

Missing `samesite`, `secure`, and `httponly` flags that were set on the original cookie. Some browsers will not delete the cookie if attributes do not match.

**Action:** Pass the same `samesite`, `secure`, and `httponly` values used in `set_cookie`.

### 1.4 CORS middleware not added when FRONTEND_ORIGIN is unset (MEDIUM / IMPROVE)

**File:** `backend/app/main.py:23-31`

```python
frontend_origin = os.getenv("FRONTEND_ORIGIN", "").strip()
if frontend_origin:
    app.add_middleware(...)
```

When `FRONTEND_ORIGIN` is empty (local Docker default), no CORS middleware is added at all. This is fine for same-origin Docker use but means any cross-origin Vercel deployment silently fails if the env var is forgotten.

**Action:** Log a warning at startup if `FRONTEND_ORIGIN` is unset and the app is not in local mode.

### 1.5 No rate limiting on login endpoint (MEDIUM / CONSIDER)

**File:** `backend/app/main.py:412`

No throttle on `POST /api/auth/login`. With hardcoded credentials this is low risk, but still allows brute-force attempts.

**Action:** Consider adding a simple in-memory rate limiter (e.g. slowapi) or a per-IP delay after N failed attempts.

### 1.6 AI request functions duplicate HTTP/error logic (LOW / IMPROVE)

**Files:** `backend/app/main.py:285-317` and `backend/app/main.py:338-394`

`request_openrouter_math_check()` and `request_openrouter_structured_response()` share identical header construction, timeout, error handling, and try/except structure.

**Action:** Extract a shared `_call_openrouter(messages, ...)` helper.

### 1.7 response.json() not wrapped in try/except (MEDIUM / FIX)

**File:** `backend/app/main.py:313, 385`

If OpenRouter returns non-JSON (e.g. an HTML error page), `response.json()` raises an unhandled exception that becomes a 500 instead of a clean 503.

**Action:** Wrap in try/except and raise `HTTPException(503)`.

### 1.8 No input length limit on chat messages (LOW / IMPROVE)

**File:** `backend/app/main.py:86`

```python
content: str = Field(min_length=1)
```

No `max_length`. Users can send arbitrarily large payloads to the AI endpoint, causing cost and timeout issues.

**Action:** Add `max_length=10000` (or similar reasonable limit).

### 1.9 OpenRouter model name is hardcoded (LOW / IMPROVE)

**File:** `backend/app/main.py:37`

```python
OPENROUTER_MODEL = "openai/gpt-oss-120b"
```

Requires code change and rebuild to switch models.

**Action:** Read from env var with fallback: `os.getenv("OPENROUTER_MODEL", "openai/gpt-oss-120b")`.

### 1.10 Monolithic backend file (MEDIUM / IMPROVE)

**File:** `backend/app/main.py` (521 lines)

A single file contains all concerns: CORS config, Pydantic models, database connection and initialization, SQL queries, session management, auth routes, board routes, AI routes, OpenRouter HTTP calls, JSON parsing, and static file serving. As the app grows, this becomes difficult to navigate, test in isolation, and maintain.

**Action:** Split into modules under `backend/app/`:
- `models.py` — Pydantic request/response models
- `database.py` — connection helper, initialization, queries
- `auth.py` — session management, login/logout/me routes
- `board.py` — board CRUD routes
- `ai.py` — OpenRouter client, chat/test routes, JSON parsing
- `main.py` — FastAPI app creation, CORS, static serving, router includes

### 1.11 No handling for SQLite "database is locked" errors (MEDIUM / CONSIDER)

**File:** All database operations

Under concurrent write load, SQLite can raise `OperationalError: database is locked`. No retry or graceful error response exists.

**Action:** Consider setting a `timeout` on `sqlite3.connect()` (e.g. `sqlite3.connect(db_path, timeout=5)`) and catching `OperationalError` with a 503 response.

---

## 2. Frontend

### 2.1 Race condition in concurrent board saves (HIGH / FIX)

**File:** `frontend/src/app/page.tsx:104-125`

```typescript
const handleBoardChange = async (nextBoard: BoardData) => {
  setBoard(nextBoard);
  setIsSaving(true);
  // PUT /api/board with nextBoard
};
```

If the user makes rapid changes (e.g. dragging multiple cards), multiple PUT requests fire concurrently. Later responses can overwrite earlier ones, and the `isSaving` / `saveError` flags race.

**Action:** Serialize saves with a queue or debounce. The simplest fix is to debounce `handleBoardChange` by ~300ms so only the last state is sent.

### 2.2 No beforeunload warning for unsaved changes (MEDIUM / FIX)

**File:** `frontend/src/app/page.tsx`

No `beforeunload` handler. If the user closes the tab while a save is in flight or after a save error, data is silently lost.

**Action:** Add a `useEffect` that registers a `beforeunload` listener when `isSaving` or `saveError` is truthy.

### 2.3 Login error does not distinguish 401 from server error (LOW / FIX)

**File:** `frontend/src/app/page.tsx:84-87`

```typescript
if (!response.ok) {
  setError("Invalid credentials");
}
```

A 500 server error shows "Invalid credentials" instead of a meaningful message.

**Action:** Check `response.status === 401` for credentials; show a generic "Server error" for other codes.

### 2.4 No fetch timeout (MEDIUM / IMPROVE)

**File:** `frontend/src/app/page.tsx` — all fetch calls

No `AbortController` timeout on any fetch. A hung backend causes the UI to spin indefinitely.

**Action:** Add an AbortController with a 30-second timeout to fetch calls, especially the AI chat endpoint.

### 2.5 New cards array created every render for KanbanColumn (LOW / IMPROVE)

**File:** `frontend/src/components/KanbanBoard.tsx:212`

```typescript
cards={column.cardIds.map((cardId) => board.cards[cardId])}
```

A new array reference is created on every render, causing `KanbanColumn` to re-render even when cards have not changed.

**Action:** Memoize with `useMemo` if performance becomes noticeable. Low priority for current board sizes.

### 2.6 Index-based key on chat messages (LOW / IMPROVE)

**File:** `frontend/src/components/AISidebar.tsx:53`

```typescript
key={`${message.role}-${index}`}
```

If messages are ever reordered or removed, React will misidentify elements. In practice the current append-only pattern makes this safe, but it is fragile.

**Action:** Assign a unique ID to each message at creation time.

### 2.7 Stale board state sent to AI chat (MEDIUM / IMPROVE)

**File:** `frontend/src/app/page.tsx:162`

The `board` reference captured in `handleSendMessage` could be stale if a save is in flight when the user sends a chat message.

**Action:** Use a ref (`useRef`) for the latest board state when constructing the AI chat payload.

### 2.8 Password state not cleared after login (LOW / FIX)

**File:** `frontend/src/app/page.tsx:27-28`

```typescript
const [username, setUsername] = useState("user");
const [password, setPassword] = useState("password");
```

Password remains in React state after successful login. Visible in React DevTools.

**Action:** Clear password after successful login: `setPassword("")`.

### 2.9 No error boundary (MEDIUM / CONSIDER)

**File:** Frontend app structure

No React Error Boundary exists. A render error in any component crashes the entire page with a white screen.

**Action:** Add an Error Boundary wrapper around the board and AI sidebar.

### 2.10 Accessibility: color contrast on gray text (LOW / CONSIDER)

**File:** `frontend/src/app/globals.css`

```css
--gray-text: #888888;
```

`#888888` on a white background has a contrast ratio of ~3.5:1, which fails WCAG AA (requires 4.5:1 for normal text).

**Action:** Darken to `#6b6b6b` or similar to meet AA.

### 2.11 Accessibility: decorative elements not hidden from screen readers (LOW / CONSIDER)

**File:** `frontend/src/components/KanbanBoard.tsx:151-152`

Decorative gradient overlays lack `aria-hidden="true"`.

**Action:** Add `aria-hidden="true"` to purely decorative `<div>` elements.

---

## 3. Infrastructure

### 3.1 Docker container runs as root (HIGH / FIX)

**File:** `Dockerfile`

No `USER` directive. The container process runs as UID 0. If the container is compromised, the attacker has root within the container.

**Action:** Add before CMD:
```dockerfile
RUN useradd -m -u 1000 appuser
USER appuser
```

### 3.2 No Docker HEALTHCHECK (MEDIUM / FIX)

**File:** `Dockerfile`

No HEALTHCHECK instruction. Docker and orchestrators cannot detect if the app is degraded.

**Action:** Add:
```dockerfile
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"
```

### 3.3 .dockerignore missing .env and test files (HIGH / FIX)

**File:** `.dockerignore`

Missing entries that can leak secrets or bloat the image:
- `.env` / `.env.*` — secrets copied into image layers
- `docs/` — unnecessary documentation
- `scripts/` — dev scripts
- `frontend/tests/` — E2E tests
- `backend/tests/` — backend tests
- `**/.DS_Store`

**Action:** Add all of the above to `.dockerignore`.

### 3.4 Floating base image tags (MEDIUM / IMPROVE)

**File:** `Dockerfile:1, 9`

```dockerfile
FROM node:22-bookworm-slim AS frontend-build
FROM python:3.12-slim
```

Uses floating tags. A rebuild on a different day may pull a different patch version, causing non-reproducible builds.

**Action:** Pin to specific versions (e.g. `node:22.14.0-bookworm-slim`, `python:3.12.9-slim`).

### 3.5 Start scripts do not validate .env existence (MEDIUM / FIX)

**Files:** `scripts/start_windows.ps1:33`, `scripts/start_linux.sh:18`, `scripts/start_macos.sh:18`

All start scripts pass `--env-file "$ROOT/.env"` without checking the file exists. Docker silently fails or runs without env vars.

**Action:** Add a check before `docker run`:
```bash
if [ ! -f "$ROOT_DIR/.env" ]; then
  echo "Error: .env file not found. Copy .env.example to .env and fill in values."
  exit 1
fi
```

### 3.6 Stop scripts use force kill without graceful shutdown (LOW / IMPROVE)

**Files:** `scripts/stop_linux.sh`, `scripts/stop_macos.sh`

```bash
docker rm -f pm-mvp-container
```

`-f` sends SIGKILL immediately. The FastAPI process does not get a chance to close database connections gracefully.

**Action:** Use `docker stop --time=10` followed by `docker rm`.

### 3.7 Duplicate dependency sources (LOW / IMPROVE)

**Files:** `backend/pyproject.toml` and `backend/requirements.txt`

Same dependencies listed in two files. Easy for them to drift apart.

**Action:** Use one as the source of truth and generate the other, or remove `requirements.txt` and install from `pyproject.toml` in the Dockerfile.

### 3.8 Dependencies use >= without upper bound (LOW / CONSIDER)

**Files:** `backend/pyproject.toml:6-10`

```
"fastapi>=0.116.0"
```

A future FastAPI major version with breaking changes would be installed automatically.

**Action:** Consider pinning or adding upper bounds (e.g. `fastapi>=0.116.0,<1.0`).

---

## 4. Tests

### 4.1 Drag-and-drop E2E test is flaky (HIGH / FIX)

**File:** `frontend/tests/kanban.spec.ts:231-255`

The "moves a card between columns" test fails intermittently. Simulated mouse coordinates do not reliably trigger `@dnd-kit` pointer collision detection.

**Action:** Increase `steps` count in `page.mouse.move()`, add small delays between down/move/up, or add a `waitForSelector` for the drag overlay before releasing. Alternatively, test drag-drop via the AI chat endpoint (which calls `moveCard` on the backend) and keep a single focused pointer-drag smoke test.

### 4.2 No tests for error/failure states in frontend (MEDIUM / IMPROVE)

**File:** `frontend/src/app/page.test.tsx`

Covered: auth success, board load success, AI chat success.
Not covered: login failure, board load failure, board save failure, AI chat error, network timeout.

**Action:** Add unit tests for each error branch.

### 4.3 No test for user isolation in backend (MEDIUM / IMPROVE)

**File:** `backend/tests/test_app.py`

No test verifies that user A cannot access user B's board. The current code creates per-user boards, but this invariant is not tested.

**Action:** Add a test that logs in as two different users (requires making credentials configurable or adding a second hardcoded user for test) and verifies board isolation. Lower priority since MVP has only one user.

### 4.4 No tests for OpenRouter non-JSON responses (MEDIUM / IMPROVE)

**File:** `backend/tests/test_app.py`

Tests mock OpenRouter returning valid JSON. No test covers the case where OpenRouter returns an HTML error page or empty body — which would trigger the unhandled `response.json()` exception from finding 1.7.

**Action:** Add a test with a mock that returns `text/html` content.

### 4.5 Stress test scripts have no exit code on failure (LOW / FIX)

**Files:** `frontend/scripts/drag_stress_check.js`, `frontend/scripts/drag_stress_sloppy.js`

Scripts print `drag_failures=N` but always exit 0. CI/CD pipelines cannot detect failures.

**Action:** Add `process.exit(failures > 0 ? 1 : 0)` at the end.

---

## 5. Known MVP limitations (no action required now)

These are documented design decisions, not bugs:

| Limitation | Where documented |
|---|---|
| Hardcoded credentials (`user`/`password`) | AGENTS.md, PLAN.md Part 4 |
| In-memory session storage (lost on restart) | PLAN.md design decisions |
| Single-user MVP (multi-user schema ready) | AGENTS.md, PLAN.md |
| SQLite ephemeral on Vercel serverless | docs/DEPLOY_VERCEL.md |
| No CSRF protection | MVP scope — same-origin cookie mitigates for Docker use |

---

## Summary

| Severity | Count |
|----------|-------|
| CRITICAL | 0 |
| HIGH | 5 |
| MEDIUM | 14 |
| LOW | 12 |
| **Total** | **31** |

### Recommended action order

**Immediate (before any production exposure):**
1. [3.3] Add `.env` to `.dockerignore`
2. [3.1] Add non-root USER to Dockerfile
3. [1.1] Add session expiration
4. [1.2] Add max_age to session cookie
5. [2.1] Debounce board saves

**Short-term:**
6. [3.5] Validate .env in start scripts
7. [1.7] Wrap response.json() in try/except
8. [3.2] Add Docker HEALTHCHECK
9. [4.1] Stabilize drag-drop E2E test
10. [2.2] Add beforeunload warning
11. [2.4] Add fetch timeouts

**When convenient:**
12. [1.10] Split monolithic `main.py` into modules
13-31: Remaining MEDIUM and LOW items from each section above.
