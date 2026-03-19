import logging
import os
import time
from pathlib import Path
from secrets import token_urlsafe

from fastapi import Cookie, FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.ai import request_openrouter_structured_response, run_ai_connectivity_test
from app.auth import (
    GOOGLE_CLIENT_ID,
    SESSION_COOKIE_NAME,
    SESSION_COOKIE_SAMESITE,
    SESSION_COOKIE_SECURE,
    SESSION_TTL_SECONDS,
    VALID_PASSWORD,
    VALID_USERNAME,
    get_authenticated_username,
    sessions,
    verify_google_id_token,
)
from app.database import (
    get_connection,
    get_or_create_board_state,
    get_or_create_default_board_id,
    get_or_create_user_id,
    initialize_database,
    upsert_board_state,
)
from app.models import AIChatRequest, BoardPayload, GoogleLoginRequest, LoginRequest

logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"
INDEX_FILE = STATIC_DIR / "index.html"
STATIC_SITE_DIR = BASE_DIR / "static_site"

app = FastAPI(title="Project Management MVP API")

frontend_origin = os.getenv("FRONTEND_ORIGIN", "").strip()
if frontend_origin:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[frontend_origin],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
else:
    logger.warning("FRONTEND_ORIGIN is not set. CORS middleware is disabled. Cross-origin requests will be blocked.")


initialize_database()


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/auth/login")
def login(payload: LoginRequest, response: Response) -> dict[str, str]:
    if payload.username != VALID_USERNAME or payload.password != VALID_PASSWORD:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    session_id = token_urlsafe(32)
    sessions[session_id] = {"username": payload.username, "created_at": time.time()}
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=session_id,
        httponly=True,
        samesite=SESSION_COOKIE_SAMESITE,
        secure=SESSION_COOKIE_SECURE,
        path="/",
        max_age=SESSION_TTL_SECONDS,
    )
    return {"status": "ok"}


@app.post("/api/auth/google")
def google_login(payload: GoogleLoginRequest, response: Response) -> dict[str, str]:
    email = verify_google_id_token(payload.credential)

    session_id = token_urlsafe(32)
    sessions[session_id] = {"username": email, "created_at": time.time()}
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=session_id,
        httponly=True,
        samesite=SESSION_COOKIE_SAMESITE,
        secure=SESSION_COOKIE_SECURE,
        path="/",
        max_age=SESSION_TTL_SECONDS,
    )
    return {"status": "ok"}


@app.get("/api/auth/config")
def auth_config() -> dict[str, str | None]:
    return {"googleClientId": GOOGLE_CLIENT_ID if GOOGLE_CLIENT_ID else None}


@app.post("/api/auth/logout")
def logout(
    response: Response,
    session_id: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> dict[str, str]:
    if session_id:
        sessions.pop(session_id, None)
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        httponly=True,
        samesite=SESSION_COOKIE_SAMESITE,
        secure=SESSION_COOKIE_SECURE,
    )
    return {"status": "ok"}


@app.get("/api/auth/me")
def me(
    session_id: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> dict[str, str]:
    username = get_authenticated_username(session_id)
    return {"username": username}


@app.get("/api/board")
def get_board(
    session_id: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> dict[str, object]:
    username = get_authenticated_username(session_id)
    with get_connection() as connection:
        user_id = get_or_create_user_id(connection, username)
        board_id = get_or_create_default_board_id(connection, user_id)
        return get_or_create_board_state(connection, board_id)


@app.put("/api/board")
def put_board(
    payload: BoardPayload,
    session_id: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> dict[str, str]:
    username = get_authenticated_username(session_id)

    with get_connection() as connection:
        user_id = get_or_create_user_id(connection, username)
        board_id = get_or_create_default_board_id(connection, user_id)

        serialized = payload.model_dump_json()
        upsert_board_state(connection, board_id, serialized)

    return {"status": "ok"}


@app.post("/api/ai/test")
def ai_test(
    session_id: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> dict[str, str]:
    get_authenticated_username(session_id)
    result = run_ai_connectivity_test()
    return {"status": "ok", "result": result}


@app.post("/api/ai/chat")
def ai_chat(
    payload: AIChatRequest,
    session_id: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> dict[str, object]:
    username = get_authenticated_username(session_id)
    ai_response = request_openrouter_structured_response(
        messages=payload.messages,
        board=payload.board.model_dump(),
    )

    if ai_response.boardUpdate is None:
        return {
            "assistantMessage": ai_response.assistantMessage,
            "applied": False,
        }

    updated_board = ai_response.boardUpdate.model_dump()
    with get_connection() as connection:
        user_id = get_or_create_user_id(connection, username)
        board_id = get_or_create_default_board_id(connection, user_id)
        upsert_board_state(connection, board_id, ai_response.boardUpdate.model_dump_json())

    return {
        "assistantMessage": ai_response.assistantMessage,
        "applied": True,
        "board": updated_board,
    }


if STATIC_SITE_DIR.exists():
    app.mount("/", StaticFiles(directory=STATIC_SITE_DIR, html=True), name="frontend")
else:
    @app.get("/")
    def home() -> FileResponse:
        return FileResponse(INDEX_FILE)
