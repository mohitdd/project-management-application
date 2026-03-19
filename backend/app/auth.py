import os
import time

from fastapi import HTTPException
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

from app.models import SessionRecord

SESSION_COOKIE_NAME = "pm_session"
SESSION_TTL_SECONDS = 86400  # 24 hours

VALID_USERNAME = "user"
VALID_PASSWORD = "password"

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "").strip()

SESSION_COOKIE_SECURE = os.getenv("SESSION_COOKIE_SECURE", "false").strip().lower() == "true"
SESSION_COOKIE_SAMESITE = os.getenv("SESSION_COOKIE_SAMESITE", "lax").strip().lower()

sessions: dict[str, SessionRecord] = {}


def get_authenticated_username(session_id: str | None) -> str:
    if not session_id or session_id not in sessions:
        raise HTTPException(status_code=401, detail="Not authenticated")

    session = sessions[session_id]
    if time.time() - session["created_at"] > SESSION_TTL_SECONDS:
        sessions.pop(session_id, None)
        raise HTTPException(status_code=401, detail="Not authenticated")

    return session["username"]


def verify_google_id_token(credential: str) -> str:
    if not GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=503, detail="Google sign-in is not configured")
    try:
        idinfo = id_token.verify_oauth2_token(
            credential,
            google_requests.Request(),
            GOOGLE_CLIENT_ID,
        )
        email = idinfo.get("email")
        if not email or not idinfo.get("email_verified"):
            raise HTTPException(status_code=401, detail="Email not verified")
        return email
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Invalid Google credential") from exc
