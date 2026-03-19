# Part 3 integration notes: static Next.js served by FastAPI

## What is wired

- Frontend is built as a static export (`frontend/next.config.ts` uses `output: "export"`).
- Docker build compiles frontend in a Node stage and copies output to `backend/static_site`.
- FastAPI serves static frontend from `backend/static_site` at `/`.
- API routes (for example `/api/health`) remain in FastAPI.

## Runtime behavior

- In Docker (normal Part 3 flow), `/` serves the exported frontend app.
- If static export is not present (local backend-only runs), backend falls back to the Part 2 hello page at `backend/static/index.html`.

## Why this shape

- Keeps deployment as a single container.
- Preserves API + UI on one origin.
- Allows incremental migration from scaffold page to real frontend without breaking local backend smoke tests.
