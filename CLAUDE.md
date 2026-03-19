# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Kanban Studio** — a project management MVP with a Next.js frontend and FastAPI backend, packaged in Docker. Features: hardcoded auth, drag-and-drop Kanban board, AI assistant sidebar (via OpenRouter), and SQLite persistence.

## Development Commands

### Frontend (run from `frontend/`)

```bash
npm install          # install dependencies
npm run dev          # start dev server on port 3000
npm run build        # production static export → frontend/out/
npm run lint         # ESLint
```

### Frontend Tests (run from `frontend/`)

```bash
npm run test:unit              # run all unit tests once (Vitest)
npm run test:unit:watch        # unit tests in watch mode
npx vitest run src/lib/kanban.test.ts          # single unit test file
npx vitest run -t "moveCard"                   # single unit test by name

npm run test:e2e               # Playwright E2E tests (starts dev server automatically)
npx playwright test tests/kanban.spec.ts       # single E2E file
npx playwright test -g "adds a card"           # single E2E test by name

npm run test:all               # unit + E2E
```

### Backend (run from `backend/`)

```bash
# Install with uv
uv sync

# Run dev server
uvicorn app.main:app --host 0.0.0.0 --port 8000 --app-dir /app/backend --reload

# Tests
pytest tests/
pytest tests/test_app.py::test_health_route_returns_ok -v   # single test
ENABLE_LIVE_AI_TEST=true pytest tests/test_app.py::test_ai_test_live_smoke  # live AI test
```

### Docker (full stack)

```bash
# Windows
./scripts/start_windows.ps1    # builds image and runs container on port 8000
./scripts/stop_windows.ps1

# Linux
./scripts/start_linux.sh
./scripts/stop_linux.sh

# macOS
./scripts/start_macos.sh
./scripts/stop_macos.sh
```

The scripts build the Docker image `pm-mvp`, run it as `pm-mvp-container` on port 8000, pass a `.env` file, and mount `backend/data/` for SQLite persistence.

## Architecture

### Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, `@dnd-kit` |
| Backend | FastAPI, Python 3.12, SQLite (auto-initialized), httpx |
| AI | OpenRouter API (`openai/gpt-oss-120b`) via backend proxy |
| Container | Docker multi-stage (Node 22 build → Python 3.12 runtime) |
| Unit tests | Vitest + Testing Library + JSDOM |
| E2E tests | Playwright (Chromium, base URL `http://127.0.0.1:3000`) |
| Backend tests | pytest |

### Frontend Structure

- `src/app/page.tsx` — top-level component: auth gate, board state, AI sidebar wiring
- `src/components/KanbanBoard.tsx` — dnd-kit DndContext, drag handlers, board render
- `src/components/KanbanColumn.tsx` — droppable column with add-card form
- `src/components/KanbanCard.tsx` — draggable card
- `src/components/AISidebar.tsx` — AI chat UI
- `src/lib/kanban.ts` — `BoardData` type, `moveCard()` pure function, ID generation
- `src/lib/api.ts` — base API URL helper (proxies to backend)

### Backend Structure

Backend code lives in `backend/app/` across multiple modules:
- `main.py` — FastAPI app setup, route wiring, static file serving
- `auth.py` — authentication logic (`POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`)
- `database.py` — SQLite setup and access (`GET /api/board`, `PUT /api/board`)
- `ai.py` — OpenRouter integration (`POST /api/ai/chat`, `POST /api/ai/test`)
- `models.py` — data models

### Data Flow

1. **Auth**: Hardcoded credentials → HTTP-only cookie session (in-memory dict on backend)
2. **Board load**: `GET /api/board` returns or creates a default `BoardData` (JSON blob in SQLite)
3. **Board save**: Any mutation triggers `PUT /api/board` (optimistic save with "Saving..." indicator)
4. **AI chat**: `POST /api/ai/chat` sends conversation + current board JSON to OpenRouter; response is `{assistantMessage, boardUpdate?}`; if `boardUpdate` is present, frontend merges it and persists

### BoardData Model

```typescript
interface BoardData {
  columns: Column[];   // ordered list, each with { id, title, cardIds[] }
  cards: Record<string, Card>;  // id-indexed map
}
```

Frontend state is managed with React `useState`/`useCallback`/`useEffect` — no external state library.

### Next.js Config

`output: "export"` — the frontend builds to a static site (`frontend/out/`) served by the FastAPI backend in production.

## Design Tokens

Brand colors (defined as CSS variables in `globals.css`):
- Accent Yellow: `#ecad0a`
- Blue Primary: `#209dd7`
- Purple Secondary: `#753991`
- Dark Navy: `#032147`
- Gray Text: `#888888`

## Key Constraints

- **No emojis** in code or UI
- **No over-engineering** — keep changes minimal and direct
- **`data-testid` attributes** on interactive elements must be preserved (Playwright depends on them)
- **5 fixed columns** at initial board creation (columns can be renamed but the count is flexible)
- Sessions are **in-memory only** — they reset on server restart (by design for MVP)
- SQLite database file lives at `backend/data/` and is bind-mounted in Docker for persistence
