# Part 5: Database schema proposal (SQLite)

This is a design proposal only. No DB code is implemented in this part.

## Goals

- Persist Kanban board state per authenticated user.
- Keep board state stored as JSON for simple MVP reads/writes.
- Stay compatible with future multi-board support (do not hard-enforce one board forever).
- Keep schema minimal and easy to migrate.

## Proposed database file

- Path (proposal): `backend/data/pm.db`
- Engine: SQLite
- Creation: if file does not exist, create it at backend startup in Part 6.

## Proposed tables

### 1) users

Purpose: identity anchor for session owner and board ownership.

```sql
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

Notes:
- For MVP we will seed or upsert `user` on first access.
- Password is hardcoded in auth layer for MVP; not stored here yet.

### 2) boards

Purpose: board metadata and ownership.

```sql
CREATE TABLE IF NOT EXISTS boards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id)
);
```

Indexes:

```sql
CREATE INDEX IF NOT EXISTS idx_boards_user_id ON boards(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS ux_boards_user_default
  ON boards(user_id)
  WHERE is_default = 1;
```

Notes:
- This supports many boards per user in future.
- MVP behavior remains one active board by selecting `is_default = 1`.
- We intentionally avoid schema constraints that prevent adding multiple boards later.

### 3) board_states

Purpose: JSON snapshot for current board data.

```sql
CREATE TABLE IF NOT EXISTS board_states (
  board_id INTEGER PRIMARY KEY,
  state_json TEXT NOT NULL,
  schema_version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE
);
```

Notes:
- One current snapshot per board (`board_id` PK).
- `state_json` stores the board model as serialized JSON string.
- `schema_version` supports future JSON shape migrations.

## JSON serialization format

`state_json` proposal (aligns current frontend model):

```json
{
  "columns": [
    { "id": "col-backlog", "title": "Backlog", "cardIds": ["card-1"] }
  ],
  "cards": {
    "card-1": { "id": "card-1", "title": "Example", "details": "Text" }
  }
}
```

Validation rules (Part 6):
- Must include `columns` (array) and `cards` (object map).
- Every `cardId` referenced by columns must exist in `cards`.
- `id` fields must be non-empty strings.

## Data lifecycle

### Read flow (proposed)
1. Resolve authenticated username from cookie-backed session.
2. Find/create user row.
3. Find default board for user; create one if missing.
4. Read `board_states.state_json` for that board.
5. If missing state, initialize with frontend-compatible default board JSON.

### Write flow (proposed)
1. Resolve authenticated user and default board.
2. Validate incoming board JSON.
3. Upsert into `board_states` by `board_id`.
4. Update `updated_at` fields.

## Migration/init strategy (Part 6)

At app startup:
- Ensure `backend/data/` exists.
- Open SQLite connection.
- Execute `CREATE TABLE IF NOT EXISTS` statements for all tables.
- Execute index creation statements.
- Keep migration history simple for MVP via monotonic SQL scripts in `backend/migrations/` (if needed).

Proposed initial migration files:
- `001_init_users_boards_board_states.sql`

## Why JSON snapshot table for MVP

- Matches current frontend structure directly.
- Minimizes complexity for drag/drop and card edits.
- Fast to ship and easy to reason about.
- Leaves room to normalize later if querying/reporting needs increase.

## Future extension path

- Multi-board UI: add board selection, keep current schema.
- Optional board history/audit: add `board_state_events` append-only table.
- Rich auth: add password hash or external auth provider mapping in `users`.
- Collaboration: add membership table (`board_members`).

## Open decisions requiring user sign-off

1. Confirm using `boards` + `board_states` split (metadata vs JSON snapshot).
2. Confirm default-board strategy (`is_default = 1`) for MVP behavior.
3. Confirm DB file location (`backend/data/pm.db`).
4. Confirm JSON validation strictness described above.
