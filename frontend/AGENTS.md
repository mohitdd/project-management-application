# Frontend context

This document describes the current state of the frontend app in `frontend/`.

## Stack and tooling

- Framework: Next.js 16 (App Router) with React 19 and TypeScript.
- Styling: Tailwind CSS v4 + CSS variables in `src/app/globals.css`.
- Drag and drop: `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`.
- Unit tests: Vitest + Testing Library + JSDOM.
- E2E tests: Playwright.

## Current app behavior

- Landing route `/` is login-gated. Unauthenticated users see sign-in first.
- After login, board state is fetched from backend `GET /api/board`.
- Board mutations are persisted to backend with `PUT /api/board`.
- User can:
  - Sign in with MVP credentials (`user` / `password`).
  - Sign in with Google (when `GOOGLE_CLIENT_ID` is configured). The Google button and "or" divider appear automatically; hidden when not configured.
  - Log out and return to sign-in view.
  - Rename fixed columns.
  - Add cards to a column.
  - Remove cards.
  - Drag cards within and across columns.
- AI sidebar allows chat-driven board updates.
- Google client ID is discovered via `NEXT_PUBLIC_GOOGLE_CLIENT_ID` env var (build-time) or `GET /api/auth/config` (runtime fallback for Docker).

## Key files

- `src/types/google.d.ts`
  - TypeScript declarations for Google Identity Services (`window.google.accounts.id`).
- `src/app/layout.tsx`
  - Global layout, metadata, font configuration, and Google Identity Services script loading.
- `src/app/page.tsx`
  - Home route entry point; checks auth session, loads board data, persists board updates, handles Google sign-in callback, and manages AI chat.
- `src/app/globals.css`
  - Global styles and design tokens.
- `src/components/KanbanBoard.tsx`
  - Controlled Kanban UI component.
  - Handles drag start/end and emits board mutations through `onBoardChange`.
- `src/components/KanbanColumn.tsx`
  - Column UI, editable title, droppable area, card list, add-card form.
- `src/components/KanbanCard.tsx`
  - Sortable card item and delete action.
- `src/components/NewCardForm.tsx`
  - Expand/collapse add-card form and submit/cancel flow.
- `src/components/KanbanCardPreview.tsx`
  - Drag overlay card preview.
- `src/lib/kanban.ts`
  - Shared types (`Card`, `Column`, `BoardData`), initial data, `moveCard()`, `createId()`.

## Data model (frontend)

- `BoardData`
  - `columns: Column[]` where each `Column` has ordered `cardIds`.
  - `cards: Record<string, Card>` as an id-indexed dictionary.
- Column order is represented by array order in `columns`.
- Card order in a column is represented by `column.cardIds` order.

## Existing tests

- `src/lib/kanban.test.ts`
  - Validates `moveCard()` for:
    - reordering in same column,
    - moving to another column,
    - dropping at column end.
- `src/components/KanbanBoard.test.tsx`
  - Verifies:
    - board renders five columns,
    - column rename,
    - add/remove card flow.
- `src/components/AISidebar.tsx`
  - Chat sidebar UI for AI-driven board updates.
- `src/lib/api.ts`
  - API URL helper supporting `NEXT_PUBLIC_API_BASE_URL` for cross-origin setups.
- `src/app/page.test.tsx`
  - Verifies:
    - unauthenticated session shows sign-in,
    - successful login triggers board loading flow,
    - AI chat send/receive with board update,
    - Google "or" divider shown when config returns a client ID,
    - Google divider hidden when config returns null.
- `tests/kanban.spec.ts`
  - E2E checks:
    - login shown before board,
    - board loads after login,
    - card add flow,
    - AI chat-driven card move between columns,
    - logout flow,
    - AI chat send with board auto-refresh.

## Constraints

- Preserve existing `data-testid` conventions used by tests.
- Keep styles aligned to design tokens in `globals.css`.
- Prefer minimal, incremental refactors over broad rewrites.
