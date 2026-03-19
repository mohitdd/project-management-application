# Part 9: Structured output contract proposal (AI board updates)

This is a proposal for approval before implementation.

## Goals

- Return machine-parseable AI responses.
- Allow normal chat responses with no board mutation.
- Allow optional full-board replacement when a board update is requested.
- Validate everything server-side before any write.
- Persist update atomically only when valid.

## Proposed endpoint behavior

- Endpoint (proposal): `POST /api/ai/chat`
- Auth: required (same cookie session as existing protected routes).
- Request includes:
  - `messages`: conversation history from the sidebar.
  - `board`: current board JSON snapshot from backend/frontend state.
- Response includes:
  - assistant text reply
  - optional board update payload

## Request contract (proposal)

```json
{
  "messages": [
    { "role": "user", "content": "Move card-2 to In Progress and rename it" }
  ],
  "board": {
    "columns": [
      { "id": "col-backlog", "title": "Backlog", "cardIds": ["card-1", "card-2"] }
    ],
    "cards": {
      "card-1": { "id": "card-1", "title": "A", "details": "..." },
      "card-2": { "id": "card-2", "title": "B", "details": "..." }
    }
  }
}
```

### Request validation rules

- `messages` must be a non-empty array.
- Allowed `role`: `user`, `assistant`, `system`.
- `content` must be non-empty text.
- `board` must satisfy existing board schema rules already enforced in backend:
  - `columns` + `cards` required,
  - every `column.cardIds[]` exists in `cards`,
  - each `cards` key matches `card.id`.

## AI structured response contract (proposal)

```json
{
  "assistantMessage": "Done. I moved the card to In Progress and updated the title.",
  "boardUpdate": {
    "columns": [
      { "id": "col-backlog", "title": "Backlog", "cardIds": ["card-1"] },
      { "id": "col-progress", "title": "In Progress", "cardIds": ["card-2"] }
    ],
    "cards": {
      "card-1": { "id": "card-1", "title": "A", "details": "..." },
      "card-2": { "id": "card-2", "title": "Updated title", "details": "..." }
    }
  }
}
```

### Field definitions

- `assistantMessage` (required, string): user-visible AI reply.
- `boardUpdate` (optional, object or `null`): full replacement board snapshot.
  - If absent or `null`: no board mutation.
  - If present: must pass full board schema validation.

## Why full snapshot for MVP

- Reuses existing `PUT /api/board` style payload shape.
- Simplifies validation and persistence.
- Avoids partial patch complexity and merge edge cases.
- Keeps atomic write behavior straightforward.

## Backend processing flow (proposal)

1. Authenticate request.
2. Validate request body (`messages`, `board`).
3. Build AI prompt context with:
   - compact policy instructions,
   - message history,
   - current board JSON.
4. Call OpenRouter model.
5. Parse AI output as JSON.
6. Validate AI JSON against response contract.
7. If `boardUpdate` exists:
   - validate with board schema,
   - persist in one DB write transaction,
   - return assistant message + updated board.
8. If no `boardUpdate`:
   - return assistant message only.

If any validation fails, return clear non-crashing errors and do not mutate DB.

## Proposed response envelope from backend

```json
{
  "assistantMessage": "Done.",
  "applied": true,
  "board": {
    "columns": [],
    "cards": {}
  }
}
```

Notes:
- `applied = false` when AI returns text only.
- `board` returned only when applied, so frontend can refresh immediately.

## Failure model (proposal)

- `401`: not authenticated.
- `422`: invalid request body.
- `503`: AI provider unavailable / invalid API key / malformed AI output.
- In all failure cases: no board mutation.

## Test plan for Part 9 implementation

- Unit: response schema valid with no `boardUpdate` (`applied=false`).
- Unit: response schema valid with `boardUpdate` (`applied=true`, DB updated).
- Unit: malformed AI JSON -> `503`, no DB write.
- Unit: invalid `boardUpdate` references -> `503`, no DB write.
- Integration: chat request updates board and returns refreshed board.

## Open decisions for sign-off

1. Confirm endpoint path `POST /api/ai/chat`.
2. Confirm full-board replacement approach for `boardUpdate` (not patch ops).
3. Confirm response envelope shape:
   - `assistantMessage` (required)
   - `applied` (required boolean)
   - `board` (only when `applied=true`)
4. Confirm failure status for malformed AI output remains `503` for MVP.
