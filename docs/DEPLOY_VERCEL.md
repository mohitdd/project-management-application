# Deploy to Vercel

This project can be deployed on Vercel using two projects:

- frontend project (Next.js static app)
- backend project (FastAPI serverless function)

Important MVP limitations on Vercel:
- Sessions are in-memory, so users may be logged out on cold starts/redeploys.
- SQLite on serverless is ephemeral. Data can reset between deployments/scaling events.

## 1) Backend deployment (Vercel project rooted at backend)

Backend files for Vercel are included:
- backend/api/index.py
- backend/vercel.json
- backend/requirements.txt

### Steps

1. In Vercel, create a new project and set root directory to backend.
2. Set environment variables in that backend Vercel project:
   - OPENROUTER_API_KEY = your key
   - FRONTEND_ORIGIN = https://<your-frontend-domain>
   - SESSION_COOKIE_SECURE = true
   - SESSION_COOKIE_SAMESITE = none
3. Deploy.
4. Save your backend URL, for example:
   - https://pm-backend.vercel.app

## 2) Frontend deployment (Vercel project rooted at frontend)

### Steps

1. In Vercel, create a second project and set root directory to frontend.
2. Set this environment variable in the frontend Vercel project:
   - NEXT_PUBLIC_API_BASE_URL = https://<your-backend-domain>
3. Deploy.
4. Open the frontend URL and verify login + board load.

## 3) Verify after deploy

1. Open the frontend URL.
2. Sign in using:
   - username: user
   - password: password
3. Confirm board loads.
4. Use AI sidebar and send a prompt.
5. Confirm assistant reply appears.
6. Confirm board updates automatically when `applied=true`.

## 4) Troubleshooting

- 503 from AI endpoints:
  - Check OPENROUTER_API_KEY in backend project.
- Login does not persist:
  - Confirm backend env values:
    - SESSION_COOKIE_SECURE=true
    - SESSION_COOKIE_SAMESITE=none
  - Confirm FRONTEND_ORIGIN exactly matches frontend URL (including https).
- CORS errors in browser:
  - Verify FRONTEND_ORIGIN is set correctly in backend project.
- Board data resets:
  - Expected with SQLite on serverless. For persistent cloud deployment, use managed DB + persistent session store.
