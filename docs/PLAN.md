# Project plan (MVP)

This plan follows [AGENTS.md](../AGENTS.md) as the source of truth if any conflict appears.

## Global constraints

- Tech stack: Next.js frontend, FastAPI backend, SQLite database, Docker runtime.
- Python package manager in container: `uv`.
- AI provider/model: OpenRouter with `openai/gpt-oss-120b`.
- MVP auth: hardcoded credentials (`user` / `password`) with cookie-based session state.
- MVP data shape: support one board per signed-in user in behavior, but do **not** hard-enforce single-board-only schema constraints for future flexibility.
- Documentation and execution notes live in `docs/`.

## Part 1: Planning and documentation

### Checklist

- [x] Expand this plan with concrete implementation steps, testing, and success criteria.
- [x] Create [frontend/AGENTS.md](../frontend/AGENTS.md) describing the current frontend architecture and test setup.
- [x] Confirm sequence and assumptions with user before code implementation.

### Tests

- [x] N/A (documentation only), but perform a consistency review across [AGENTS.md](../AGENTS.md) and this file.

### Success criteria

- [x] User explicitly approves plan and assumptions.
- [x] Frontend architecture context is documented for future implementation phases.

## Part 2: Scaffolding (Docker + FastAPI + scripts)

### Checklist

- [x] Create backend app skeleton in `backend/` with FastAPI entrypoint.
- [x] Add Dockerfile and supporting container config at repo root (or clearly documented location).
- [x] Add startup/shutdown scripts in `scripts/` for Windows, macOS, Linux.
- [x] Implement initial "hello world" static response served by FastAPI.
- [x] Add one sample API route (e.g., `/api/health`) for connectivity verification.
- [x] Ensure backend can serve static files path later (placeholder wiring only in this phase).

### Tests

- [x] Backend unit test for `/api/health` returns 200 and expected payload.
- [x] Smoke test to verify static hello page is reachable.
- [x] Script smoke tests: start script boots app, stop script terminates process cleanly (Windows verified).

### Success criteria

- [x] `docker build` succeeds.
- [x] Container starts and serves hello page + API route locally.
- [ ] Start/stop scripts work on each targeted OS family.

## Part 3: Frontend integration (static build served by backend)

### Checklist

- [x] Build Next.js frontend static output from `frontend/`.
- [x] Configure backend to serve generated frontend assets at `/`.
- [x] Keep existing Kanban demo behavior intact when loaded through backend.
- [x] Add integration wiring documentation to `docs/`.

### Tests

- [x] Frontend unit tests continue to pass.
- [x] End-to-end/integration test: visiting `/` renders Kanban board through backend.
- [x] Static asset smoke test: JS/CSS files load without 404.

### Success criteria

- [x] Kanban demo is visible at `/` when running full stack.
- [x] No regressions in existing frontend test suite.

## Part 4: MVP sign-in and sign-out flow

### Checklist

- [x] Add login UI route/page shown before board access.
- [x] Implement backend auth endpoints using hardcoded credentials.
- [x] Implement cookie-based session state (HTTP-only cookie).
- [x] Gate board routes so unauthenticated users are redirected/blocked.
- [x] Add logout endpoint and UI action to clear session.

### Tests

- [x] Backend test: valid credentials create session cookie.
- [x] Backend test: invalid credentials rejected.
- [x] Backend test: protected endpoint fails without valid session.
- [x] Frontend integration test: login -> board visible.
- [x] Frontend integration test: logout -> board hidden, login shown.

### Success criteria

- [x] Only authenticated users can access Kanban endpoints/pages.
- [x] Session persists across page reload while cookie is valid.
- [x] Logout reliably invalidates session.

## Part 5: Database modeling and design sign-off

### Checklist

- [x] Propose SQLite schema for users, boards, and board state JSON.
- [x] Keep schema compatible with future multi-board support.
- [x] Document migration/init strategy (create DB if missing).
- [x] Document data lifecycle and serialization format in `docs/`.
- [x] Request explicit user sign-off before implementation.

### Tests

- [x] Design review checklist only (no code yet).

### Success criteria

- [x] User approves schema and persistence approach.
- [x] Documentation clearly states MVP and future extension path.

## Part 6: Backend Kanban APIs

### Checklist

- [x] Implement DB initialization on startup if DB file does not exist.
- [x] Add authenticated routes to read board state for current user.
- [x] Add authenticated routes to update board/cards/columns state.
- [x] Validate payload shape at API boundary.
- [x] Add minimal error handling for invalid sessions and malformed input.

### Tests

- [x] Unit tests for create/read/update board state flows.
- [x] Test DB auto-creation path on fresh environment.
- [x] Auth tests for all Kanban routes.
- [x] Negative tests for invalid payloads.

### Success criteria

- [x] Signed-in user can persist and retrieve board state across restarts.
- [x] Unauthorized access is blocked.
- [x] DB initializes automatically on first run.

## Part 7: Frontend + backend persistence wiring

### Checklist

- [x] Replace frontend in-memory state bootstrapping with backend fetch on load.
- [x] Persist board changes (create/edit/move cards, rename columns) via API.
- [x] Add loading and error states for save/fetch operations.
- [x] Ensure optimistic UI is simple and consistent (or document non-optimistic approach).
- [x] Improve drag/drop reliability by using pointer-first collision detection with fallback and alternate collision target resolution.

### Tests

- [x] Frontend unit tests for API client/state transitions.
- [x] Integration tests for end-to-end board persistence.
- [x] Regression tests for drag-and-drop and edit flows with backend.

### Success criteria

- [x] Board mutations persist and reload correctly from backend.
- [x] Existing Kanban interactions remain functional.

## Design decisions recorded during implementation

- Deployment shape remains single-container for MVP; backend serves static frontend export at `/`.
- Session auth storage is in-memory (`pm_session` lookup map) for MVP simplicity.
- Board persistence uses SQLite JSON snapshot (`board_states.state_json`) with schema versioning.
- Container restart persistence is ensured via host-mounted `backend/data` volume in start scripts.
- Frontend board updates use immediate local UI update + async `PUT /api/board`, with explicit save status/error messaging.
- Drag/drop reliability strategy uses pointer-first collision detection (`pointerWithin`) with fallback (`closestCorners`) and alternate collision target selection when collision resolves to the same source column.

## Part 8: AI connectivity baseline

### Checklist

- [x] Add OpenRouter client configuration in backend using env var.
- [x] Implement a simple backend route/service call to AI model.
- [x] Add connectivity command/test using prompt `2+2`.
- [x] Add safe error reporting for missing/invalid API key.

### Tests

- [x] Unit test with mocked AI client.
- [x] Optional live integration smoke test (guarded by env flag).
- [x] Verify expected response includes correct arithmetic result.

### Success criteria

- [x] Backend can successfully call OpenRouter model.
- [x] Failures are clear and non-crashing.

## Part 9: Structured output contract for AI board updates

### Checklist

- [x] Propose exact structured output JSON schema for user approval before implementation.
- [x] Include fields for assistant reply text and optional board update payload.
- [x] Include conversation history + current board JSON in AI request context.
- [x] Implement schema validation before applying AI-suggested changes.
- [x] Apply validated updates atomically to persisted board state.

### Tests

- [x] Unit tests for schema validation success/failure.
- [x] Unit tests for “response only” (no board update) path.
- [x] Unit tests for valid board update application path.
- [x] Negative tests for malformed or partial AI output.

### Success criteria

- [x] AI responses are machine-validated before mutation.
- [x] Optional board updates are safely applied only when valid.

## Part 10: AI sidebar UX and live board refresh

### Checklist

- [x] Build sidebar chat UI integrated into main board layout.
- [x] Add message history rendering and input/submit behavior.
- [x] Connect sidebar to backend AI endpoint.
- [x] On AI-approved board updates, refresh local board state automatically.
- [x] Keep UI aligned with project color scheme and existing design language.

### Tests

- [x] Component tests for sidebar interactions.
- [x] Integration tests for chat send/receive.
- [x] Integration tests for AI-driven board update + auto-refresh behavior.
- [x] Regression test to ensure manual board interactions still work.

### Success criteria

- [x] User can chat with AI in sidebar and receive responses.
- [x] AI-triggered board changes appear without manual page reload.
- [x] Core board usability remains stable.

## Part 11: Google OAuth Authentication

### Checklist

- [x] Add `google-auth` dependency to backend (`pyproject.toml`, `requirements.txt`).
- [x] Add `GoogleLoginRequest` model to `backend/app/models.py`.
- [x] Add `GOOGLE_CLIENT_ID` config and `verify_google_id_token()` to `backend/app/auth.py`.
- [x] Add `POST /api/auth/google` route for Google credential verification and session creation.
- [x] Add `GET /api/auth/config` route to expose Google Client ID to frontend at runtime.
- [x] Add cookie configuration env vars (`SESSION_COOKIE_SECURE`, `SESSION_COOKIE_SAMESITE`).
- [x] Add TypeScript declarations for Google Identity Services (`frontend/src/types/google.d.ts`).
- [x] Add GIS script tag to `frontend/src/app/layout.tsx`.
- [x] Add Google client ID discovery (env var with `/api/auth/config` fallback) to `page.tsx`.
- [x] Add Google Sign-In button with "or" divider to login form (hidden when not configured).
- [x] Add Google credential callback to POST `/api/auth/google` and authenticate.
- [x] Create `docs/PART11_GOOGLE_AUTH.md` documentation.

### Tests

- [x] Backend: Google login creates session and `/api/auth/me` returns email.
- [x] Backend: Invalid Google token returns 401.
- [x] Backend: Missing `GOOGLE_CLIENT_ID` returns 503.
- [x] Backend: Google user gets own board (isolated from dummy user).
- [x] Backend: `/api/auth/config` returns client ID when set.
- [x] Backend: `/api/auth/config` returns null when not configured.
- [x] Backend: Logout works for Google sessions.
- [x] Frontend unit: Google "or" divider shows when config returns a client ID.
- [x] Frontend unit: Google divider hidden when config returns null.
- [x] Frontend E2E: All 6 existing tests pass with new route mocks.

### Success criteria

- [x] Google sign-in works end-to-end when `GOOGLE_CLIENT_ID` is configured.
- [x] Dummy login continues to work when Google is not configured.
- [x] Each Google user gets their own isolated board.
- [x] All backend tests pass (29 passed, 1 skipped).
- [x] All frontend unit tests pass (14 passed).
- [x] All frontend E2E tests pass (6 passed).
- [x] ESLint clean.

## Implementation order and stop points

- [ ] Complete Part 1 and wait for explicit user approval.
- [ ] Complete each subsequent part in order, validating tests before moving on.
- [ ] For Part 5 schema and Part 9 structured outputs schema: stop and request explicit sign-off before implementation.