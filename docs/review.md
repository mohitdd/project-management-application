# Kanban Studio - Code Review

**Date**: 2026-03-16
**Scope**: Full codebase (~3,600 lines across 27 files)

---

## Summary

| Severity | Count | Key Examples |
|----------|-------|-------------|
| Critical | 2 | Exposed API key in `.env`, hardcoded credentials |
| High | 5 | In-memory sessions, no CSRF, no auth rate limiting |
| Medium | 8 | Missing input validation, weak ID generation, lenient AI JSON parsing |
| Low | 27+ | Logging gaps, generic error messages, no API docs |

**Strengths**: Good type safety (Pydantic + TypeScript strict), secure cookie config, clean component separation, solid test foundation (Vitest + Playwright + pytest), efficient Docker multi-stage build.

---

## Critical Issues

### 1. API Key Exposed in `.env`

- **File**: `.env`
- `OPENROUTER_API_KEY` is in plaintext and potentially tracked in version control
- **Risk**: API key compromise, unauthorized usage, financial exposure
- **Fix**: Remove from repo, ensure `.env` is in `.gitignore`, use secrets management

### 2. Hardcoded Credentials

- **File**: `backend/app/auth.py` (lines 13-14)
- `VALID_USERNAME = "user"` and `VALID_PASSWORD = "password"`
- **Risk**: Trivial credentials; no password hashing
- **Fix**: Use proper auth (OAuth-only or hashed passwords). Acceptable only as an intentional MVP shortcut with documented scope.

---

## High Severity

### 3. In-Memory Session Store

- **File**: `backend/app/auth.py` (line 21)
- `sessions: dict[str, SessionRecord] = {}` - lost on restart, no multi-process support
- **Fix**: Use Redis or database-backed sessions for production

### 4. No CSRF Protection

- State-changing endpoints (`PUT /api/board`, `POST /api/ai/chat`) lack CSRF tokens
- SameSite cookie is set (good), but not sufficient alone
- **Fix**: Add CSRF token validation

### 5. No Rate Limiting on Auth

- `/api/auth/login` and `/api/auth/google` accept unlimited requests
- **Risk**: Brute force and denial of service
- **Fix**: Rate limit (e.g., 5 attempts/IP/minute)

### 6. Google OAuth Error Handling

- **File**: `backend/app/auth.py` (lines 36-50)
- `verify_google_id_token()` swallows error details
- **Fix**: Log auth failures with context for monitoring

### 7. Session Expiry Not Refreshed

- **File**: `backend/app/auth.py` (lines 24-33)
- Sessions expire 24h after creation regardless of activity
- **Fix**: Update timestamp on each authenticated request

---

## Medium Severity

### 8. No Input Length Validation

- **File**: `backend/app/models.py` (lines 20-29)
- Card titles and column names have no length limits
- **Fix**: Add `Field(max_length=200)` on text fields

### 9. Weak Card ID Generation

- **File**: `frontend/src/lib/kanban.ts` (lines 164-168)
- Uses `Math.random()` which is not cryptographically secure
- **Fix**: Use `crypto.getRandomValues()` or server-generated UUIDs

### 10. AI Response Parsing is Lenient

- **File**: `backend/app/ai.py` (lines 54-69)
- `parse_json_object()` strips markdown fences but doesn't deeply validate structure
- `StructuredAIResponse.model_validate()` catches schema mismatches (good), but malformed updates could still cause issues
- **Fix**: Add strict schema validation before persisting AI board updates

### 11. No Board State Validation on Load

- **File**: `backend/app/database.py` (lines 150-164)
- `get_or_create_board_state()` returns JSON without schema validation
- **Fix**: Validate with `BoardPayload.model_validate()` on retrieval

### 12. No Concurrency Control for Board Edits

- **File**: `backend/app/main.py` (line 154)
- Last-write-wins; no version field or ETag
- **Fix**: Add optimistic concurrency control (version counter or ETag)

### 13. Frontend Type Assertions Without Validation

- **File**: `frontend/src/app/page.tsx` (line 60)
- `const data = (await response.json()) as BoardData` - no runtime check
- **Fix**: Add runtime validation (e.g., Zod schema)

### 14. Catch-All Exception Handling

- **File**: `backend/app/ai.py` (line 45)
- `except (ValueError, Exception):` catches everything
- **Fix**: Catch specific exceptions only

---

## Low Severity

### Error Handling & Observability

- **Generic error messages** throughout frontend (`"Unable to load board"`, `"AI chat is unavailable right now."`) - no distinction between network, auth, or server errors
- **No structured logging** in backend - `logger` is imported but unused in `main.py`
- **No error tracking** integration (Sentry, etc.)
- **Health check** (`/api/health`) always returns 200, even if database is unreachable

### Architecture

- **`page.tsx` is 454 lines** with 10+ useState hooks managing auth, board, and chat - should extract into custom hooks
- **Backend mixes concerns** - route handlers in `main.py` directly call database and AI logic with no service layer
- **No API contract** - no OpenAPI spec or shared types between frontend and backend
- **No database migrations** - schema is created inline in `database.py`; no versioning (consider Alembic)

### Testing Gaps

- **`page.tsx` has no unit tests** - only covered by E2E
- **No negative tests** for empty input, XSS payloads, or extremely long text
- **No failure-case E2E tests** (network errors, auth timeouts, AI failures)
- **No contract tests** between frontend and backend
- **No concurrent database update tests**

### Minor Code Issues

- **Unused logger** in `backend/app/main.py` (line 35)
- **Redundant state** - `boardRef.current` duplicates `board` state in `page.tsx` (lines 41-43)
- **Magic number** - `SAVE_DEBOUNCE_MS = 300` has no rationale comment
- **Mixed naming** is mostly fine (Python snake_case, JS camelCase) but some constants are inconsistent

---

## Positive Aspects

1. **Pydantic models** validate all API inputs on the backend
2. **Secure cookies** - HTTPOnly and SameSite correctly configured
3. **Clean component hierarchy** - KanbanBoard/Column/Card are well-separated
4. **Good drag-and-drop UX** via @dnd-kit with proper collision detection
5. **Solid test foundation** - Vitest unit tests, Playwright E2E, pytest backend tests
6. **Docker multi-stage build** - efficient image (Node build, Python runtime)
7. **Static export** - `output: "export"` makes frontend easy to deploy
8. **Graceful Google Sign-In fallback** - works without GOOGLE_CLIENT_ID configured
9. **Optimistic save with UI feedback** - "Saving..." indicator on board mutations
10. **Non-root Docker user** - runs as `appuser` (UID 1000)

---

## Recommended Action Plan

### Phase 1: Before Any Production Use

1. Remove `.env` from version control; use secrets management
2. Add rate limiting on auth endpoints
3. Add CSRF token validation
4. Validate board state on database retrieval
5. Improve health check to verify database connectivity

### Phase 2: Short-term Hardening

1. Replace in-memory sessions with persistent store (Redis/DB)
2. Implement proper password hashing or go OAuth-only
3. Extract `page.tsx` logic into custom hooks (auth, board, chat)
4. Add structured logging and error tracking
5. Add input length limits on card/column text fields
6. Add frontend runtime validation (Zod)

### Phase 3: Production Ready

1. Set up database migrations (Alembic)
2. Add optimistic concurrency control for board edits
3. Generate and publish OpenAPI spec
4. Add comprehensive error-case tests (E2E and unit)
5. Implement request queuing/throttling for AI calls
6. Add caching layer for board state
