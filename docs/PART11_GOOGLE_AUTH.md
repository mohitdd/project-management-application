# Part 11: Google OAuth Authentication

## Overview

Google OAuth login is now supported alongside the existing dummy credentials flow. Users can sign in with their Google account to get their own persistent Kanban board. When Google credentials are not configured, the app works exactly as before with only the dummy login form.

## Architecture

The implementation uses **Google Identity Services (GIS)** with the "Sign In with Google" button (credential/one-tap flow). No OAuth redirect flow or client secret is needed on the frontend.

### Flow

1. Frontend loads `accounts.google.com/gsi/client` script (via `next/script`)
2. Frontend fetches `/api/auth/config` to discover whether Google sign-in is enabled
3. If enabled, the Google "Sign in" button renders below the dummy login form
4. User clicks the Google button, Google returns a JWT credential
5. Frontend POSTs `{ credential }` to `POST /api/auth/google`
6. Backend verifies the JWT using `google-auth` library (signature, audience, expiry)
7. Backend extracts the verified email, creates a session, sets the same HTTP-only cookie
8. From here, the flow is identical to dummy login (GET /api/board returns that user's board)

### User Identity Mapping

The Google email becomes the `username` in the existing `users` table. No database schema changes were needed. Each Google user gets their own board, isolated from other users.

## Google Cloud Console Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project (or select an existing one)
3. Navigate to **APIs & Services > Credentials**
4. Click **Create Credentials > OAuth client ID**
5. Select **Web application** as the application type
6. Under **Authorized JavaScript origins**, add:
   - `http://localhost:3000` (for local Next.js dev)
   - `http://localhost:8000` (for local Docker/backend dev)
   - Your production domain (e.g., `https://your-app.vercel.app`)
7. Click **Create** and copy the **Client ID**

## Environment Variables

| Variable | Where | Required | Purpose |
|---|---|---|---|
| `GOOGLE_CLIENT_ID` | Backend `.env` | No | Verify Google ID token audience server-side |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Frontend build env | No | Initialize GIS library (Vercel only; Docker uses `/api/auth/config`) |

### How client ID discovery works

- **Vercel deployment**: Set `NEXT_PUBLIC_GOOGLE_CLIENT_ID` as a build-time env var. The frontend reads it directly from `process.env`.
- **Docker deployment**: The frontend is built at image time (no env vars available). At runtime, it falls back to `GET /api/auth/config` which reads `GOOGLE_CLIENT_ID` from the backend's environment.
- **Local development**: Either approach works. Set `GOOGLE_CLIENT_ID` in `backend/.env` for the runtime fallback, or set `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in `frontend/.env.local` for build-time.

## Local Development

Google sign-in is **optional** for local development. Without any Google credentials configured:

- The login page shows only the dummy credentials form
- The dummy login (`user` / `password`) works as before
- No errors or warnings appear in the UI

To enable Google sign-in locally:

1. Complete the Google Cloud Console setup above
2. Add `GOOGLE_CLIENT_ID=your-client-id` to `backend/.env`
3. Restart the backend server
4. The "or" divider and Google button will appear on the login page

## Files Changed

### Backend
- `backend/requirements.txt` — Added `google-auth>=2.29.0`
- `backend/pyproject.toml` — Added `google-auth>=2.29.0` to dependencies
- `backend/app/models.py` — Added `GoogleLoginRequest` model
- `backend/app/auth.py` — Added `GOOGLE_CLIENT_ID`, `verify_google_id_token()`, cookie config env vars
- `backend/app/main.py` — Added `POST /api/auth/google` and `GET /api/auth/config` routes

### Frontend
- `frontend/src/types/google.d.ts` — TypeScript declarations for Google Identity Services
- `frontend/src/app/layout.tsx` — Added GIS script tag
- `frontend/src/app/page.tsx` — Added Google client ID fetch, GIS initialization, Google button rendering

### Tests
- `backend/tests/test_app.py` — 7 new Google auth tests
- `frontend/src/app/page.test.tsx` — 2 new tests for Google button visibility
- `frontend/tests/kanban.spec.ts` — Added `/api/auth/config` and `/api/auth/google` route mocks

## API Endpoints

### `GET /api/auth/config`
Returns the Google Client ID for frontend initialization.

**Response:**
```json
{ "googleClientId": "123456.apps.googleusercontent.com" }
```
or
```json
{ "googleClientId": null }
```

### `POST /api/auth/google`
Authenticates a user with a Google ID token.

**Request:**
```json
{ "credential": "<JWT from Google Identity Services>" }
```

**Response (success):**
```json
{ "status": "ok" }
```
Sets `pm_session` HTTP-only cookie.

**Error responses:**
- `401` — Invalid or unverified Google credential
- `503` — `GOOGLE_CLIENT_ID` not configured on the backend
