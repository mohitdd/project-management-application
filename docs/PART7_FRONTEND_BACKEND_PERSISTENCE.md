# Part 7 integration notes: frontend persistence via backend API

## What changed

- Frontend no longer bootstraps board state from in-memory `initialData` at runtime.
- After auth succeeds, frontend loads board from backend `GET /api/board`.
- Any board mutation (rename column, add/remove/move card) updates UI state and persists via `PUT /api/board`.
- Added simple UI status messaging:
  - loading board
  - saving changes
  - save error message

## Data flow

1. `page.tsx` checks session via `/api/auth/me`.
2. If authenticated, it requests `/api/board` and renders `KanbanBoard` with loaded data.
3. `KanbanBoard` emits state changes through `onBoardChange`.
4. `page.tsx` persists updated board JSON using `PUT /api/board`.

## Testing updates

- `KanbanBoard` unit test updated for controlled component mode.
- Playwright tests now mock `/api/board` GET/PUT in addition to auth endpoints.
- Existing board interaction coverage remains intact (add/move/logout/login).
