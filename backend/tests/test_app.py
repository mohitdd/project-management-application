import json
import os
from pathlib import Path
from tempfile import gettempdir
from typing import Any

import pytest
from fastapi.testclient import TestClient

TEST_DB_PATH = Path(gettempdir()) / "pm-backend-tests" / "pm-test.db"
os.environ.setdefault("PM_DB_PATH", str(TEST_DB_PATH))

from app.auth import sessions
from app.database import initialize_database
from app.main import app


@pytest.fixture(autouse=True)
def clear_sessions() -> None:
    sessions.clear()


def test_health_route_returns_ok() -> None:
    response = TestClient(app).get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_home_serves_html() -> None:
    response = TestClient(app).get("/")
    assert response.status_code == 200
    assert "text/html" in response.headers["content-type"]
    assert "Hello from FastAPI" in response.text


def test_login_sets_session_cookie_and_me_returns_user() -> None:
    client = TestClient(app)
    login_response = client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )
    assert login_response.status_code == 200
    assert "pm_session=" in login_response.headers["set-cookie"]

    me_response = client.get("/api/auth/me")
    assert me_response.status_code == 200
    assert me_response.json() == {"username": "user"}


def test_login_rejects_invalid_credentials() -> None:
    response = TestClient(app).post(
        "/api/auth/login",
        json={"username": "bad", "password": "wrong"},
    )
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid credentials"


def test_me_requires_session() -> None:
    response = TestClient(app).get("/api/auth/me")
    assert response.status_code == 401
    assert response.json()["detail"] == "Not authenticated"


def test_logout_clears_session() -> None:
    client = TestClient(app)
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )

    logout_response = client.post("/api/auth/logout")
    assert logout_response.status_code == 200

    me_response = client.get("/api/auth/me")
    assert me_response.status_code == 401


def test_board_requires_authentication() -> None:
    response = TestClient(app).get("/api/board")
    assert response.status_code == 401


def test_get_board_returns_default_state_when_empty() -> None:
    client = TestClient(app)
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )

    response = client.get("/api/board")
    assert response.status_code == 200
    data = response.json()
    assert "columns" in data
    assert "cards" in data
    assert len(data["columns"]) == 5


def test_put_board_persists_and_get_returns_updated_value() -> None:
    client = TestClient(app)
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )

    board = client.get("/api/board").json()
    board["cards"]["card-1"]["title"] = "Updated card title"

    put_response = client.put("/api/board", json=board)
    assert put_response.status_code == 200

    get_response = client.get("/api/board")
    assert get_response.status_code == 200
    assert get_response.json()["cards"]["card-1"]["title"] == "Updated card title"


def test_put_board_rejects_invalid_payload() -> None:
    client = TestClient(app)
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )

    invalid_payload = {
        "columns": [{"id": "col-a", "title": "A", "cardIds": ["card-missing"]}],
        "cards": {},
    }

    response = client.put("/api/board", json=invalid_payload)
    assert response.status_code == 422


def test_database_file_is_created_when_missing(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    db_path = tmp_path / "pm-test.db"
    monkeypatch.setenv("PM_DB_PATH", str(db_path))

    initialize_database()

    assert db_path.exists()
    monkeypatch.delenv("PM_DB_PATH", raising=False)


def test_ai_test_requires_authentication() -> None:
    response = TestClient(app).post("/api/ai/test")
    assert response.status_code == 401


def test_ai_test_returns_503_when_api_key_missing(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    client = TestClient(app)
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )

    response = client.post("/api/ai/test")
    assert response.status_code == 503
    assert response.json()["detail"] == "AI service unavailable: missing OPENROUTER_API_KEY"


def test_ai_test_returns_exact_4_when_model_response_is_valid(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")

    class StubResponse:
        status_code = 200

        @staticmethod
        def json() -> dict[str, Any]:
            return {
                "choices": [
                    {
                        "message": {
                            "content": "4",
                        }
                    }
                ]
            }

    def fake_post(*args: Any, **kwargs: Any) -> StubResponse:
        return StubResponse()

    monkeypatch.setattr("app.ai.httpx.post", fake_post)

    client = TestClient(app)
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )

    response = client.post("/api/ai/test")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "result": "4"}


@pytest.mark.skipif(
    os.getenv("ENABLE_LIVE_AI_TEST", "").lower() != "true",
    reason="Set ENABLE_LIVE_AI_TEST=true to run live OpenRouter smoke test",
)
def test_ai_test_live_smoke() -> None:
    if not os.getenv("OPENROUTER_API_KEY"):
        pytest.skip("OPENROUTER_API_KEY is not configured")

    client = TestClient(app)
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )

    response = client.post("/api/ai/test")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "result": "4"}


def test_ai_chat_requires_authentication() -> None:
    payload = {
        "messages": [{"role": "user", "content": "hello"}],
        "board": {
            "columns": [{"id": "col-a", "title": "A", "cardIds": ["card-1"]}],
            "cards": {"card-1": {"id": "card-1", "title": "T", "details": "D"}},
        },
    }
    response = TestClient(app).post("/api/ai/chat", json=payload)
    assert response.status_code == 401


def test_ai_chat_response_only_path_returns_applied_false(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")

    class StubResponse:
        status_code = 200

        @staticmethod
        def json() -> dict[str, Any]:
            return {
                "choices": [
                    {
                        "message": {
                            "content": '{"assistantMessage":"No changes needed.","boardUpdate":null}',
                        }
                    }
                ]
            }

    def fake_post(*args: Any, **kwargs: Any) -> StubResponse:
        return StubResponse()

    monkeypatch.setattr("app.ai.httpx.post", fake_post)

    client = TestClient(app)
    client.post("/api/auth/login", json={"username": "user", "password": "password"})
    board = client.get("/api/board").json()

    response = client.post(
        "/api/ai/chat",
        json={
            "messages": [{"role": "user", "content": "Any suggestions?"}],
            "board": board,
        },
    )
    assert response.status_code == 200
    assert response.json() == {
        "assistantMessage": "No changes needed.",
        "applied": False,
    }


def test_ai_chat_valid_board_update_applies_and_persists(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")

    client = TestClient(app)
    client.post("/api/auth/login", json={"username": "user", "password": "password"})
    board = client.get("/api/board").json()
    board["cards"]["card-1"]["title"] = "AI updated title"

    ai_content = {
        "assistantMessage": "Updated card title.",
        "boardUpdate": board,
    }

    class StubResponse:
        status_code = 200

        @staticmethod
        def json() -> dict[str, Any]:
            return {
                "choices": [
                    {
                        "message": {
                            "content": str(ai_content).replace("'", '"').replace("None", "null"),
                        }
                    }
                ]
            }

    def fake_post(*args: Any, **kwargs: Any) -> StubResponse:
        return StubResponse()

    monkeypatch.setattr("app.ai.httpx.post", fake_post)

    response = client.post(
        "/api/ai/chat",
        json={
            "messages": [{"role": "user", "content": "Rename card-1"}],
            "board": client.get("/api/board").json(),
        },
    )
    assert response.status_code == 200
    assert response.json()["assistantMessage"] == "Updated card title."
    assert response.json()["applied"] is True
    assert response.json()["board"]["cards"]["card-1"]["title"] == "AI updated title"

    persisted = client.get("/api/board")
    assert persisted.status_code == 200
    assert persisted.json()["cards"]["card-1"]["title"] == "AI updated title"


def test_ai_chat_rejects_malformed_ai_json(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")

    class StubResponse:
        status_code = 200

        @staticmethod
        def json() -> dict[str, Any]:
            return {
                "choices": [
                    {
                        "message": {
                            "content": "not json",
                        }
                    }
                ]
            }

    def fake_post(*args: Any, **kwargs: Any) -> StubResponse:
        return StubResponse()

    monkeypatch.setattr("app.ai.httpx.post", fake_post)

    client = TestClient(app)
    client.post("/api/auth/login", json={"username": "user", "password": "password"})
    board = client.get("/api/board").json()

    response = client.post(
        "/api/ai/chat",
        json={
            "messages": [{"role": "user", "content": "test"}],
            "board": board,
        },
    )

    assert response.status_code == 503
    assert response.json()["detail"] == "AI service unavailable: malformed AI output"


def test_ai_chat_rejects_invalid_board_update(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")

    invalid_board = {
        "columns": [{"id": "col-a", "title": "A", "cardIds": ["card-missing"]}],
        "cards": {},
    }

    class StubResponse:
        status_code = 200

        @staticmethod
        def json() -> dict[str, Any]:
            return {
                "choices": [
                    {
                        "message": {
                            "content": json_string,
                        }
                    }
                ]
            }

    json_string = '{"assistantMessage":"done","boardUpdate":' + str(invalid_board).replace("'", '"') + "}"

    def fake_post(*args: Any, **kwargs: Any) -> StubResponse:
        return StubResponse()

    monkeypatch.setattr("app.ai.httpx.post", fake_post)

    client = TestClient(app)
    client.post("/api/auth/login", json={"username": "user", "password": "password"})
    board = client.get("/api/board").json()

    response = client.post(
        "/api/ai/chat",
        json={
            "messages": [{"role": "user", "content": "test"}],
            "board": board,
        },
    )

    assert response.status_code == 503
    assert response.json()["detail"] == "AI service unavailable: malformed AI output"


def test_expired_session_returns_401(monkeypatch: pytest.MonkeyPatch) -> None:
    import time

    client = TestClient(app)
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )

    me_response = client.get("/api/auth/me")
    assert me_response.status_code == 200

    for session_record in sessions.values():
        session_record["created_at"] = time.time() - 86401

    me_response = client.get("/api/auth/me")
    assert me_response.status_code == 401


def test_ai_non_json_response_returns_503(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")

    class StubResponse:
        status_code = 200

        @staticmethod
        def json() -> Any:
            raise ValueError("No JSON")

    def fake_post(*args: Any, **kwargs: Any) -> StubResponse:
        return StubResponse()

    monkeypatch.setattr("app.ai.httpx.post", fake_post)

    client = TestClient(app)
    client.post("/api/auth/login", json={"username": "user", "password": "password"})

    response = client.post("/api/ai/test")
    assert response.status_code == 503


def test_board_load_failure_returns_error(monkeypatch: pytest.MonkeyPatch) -> None:
    client = TestClient(app)
    response = client.get("/api/board")
    assert response.status_code == 401

    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )

    response = client.put("/api/board", json={"bad": "data"})
    assert response.status_code == 422


# --- Google OAuth tests ---


def test_google_login_creates_session(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.main.verify_google_id_token", lambda cred: "alice@gmail.com")

    client = TestClient(app)
    response = client.post("/api/auth/google", json={"credential": "fake-token"})
    assert response.status_code == 200
    assert "pm_session=" in response.headers["set-cookie"]

    me_response = client.get("/api/auth/me")
    assert me_response.status_code == 200
    assert me_response.json() == {"username": "alice@gmail.com"}


def test_google_login_rejects_invalid_token(monkeypatch: pytest.MonkeyPatch) -> None:
    from fastapi import HTTPException

    def reject_token(cred: str) -> str:
        raise HTTPException(status_code=401, detail="Invalid Google credential")

    monkeypatch.setattr("app.main.verify_google_id_token", reject_token)

    client = TestClient(app)
    response = client.post("/api/auth/google", json={"credential": "bad-token"})
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid Google credential"


def test_google_login_returns_503_when_not_configured(monkeypatch: pytest.MonkeyPatch) -> None:
    from fastapi import HTTPException

    def not_configured(cred: str) -> str:
        raise HTTPException(status_code=503, detail="Google sign-in is not configured")

    monkeypatch.setattr("app.main.verify_google_id_token", not_configured)

    client = TestClient(app)
    response = client.post("/api/auth/google", json={"credential": "any"})
    assert response.status_code == 503


def test_google_user_gets_own_board(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.main.verify_google_id_token", lambda cred: "google@example.com")

    client = TestClient(app)

    # Log in as dummy user and modify board
    client.post("/api/auth/login", json={"username": "user", "password": "password"})
    board = client.get("/api/board").json()
    board["cards"]["card-1"]["title"] = "Dummy user change"
    client.put("/api/board", json=board)
    client.post("/api/auth/logout")

    # Log in as Google user
    client.post("/api/auth/google", json={"credential": "fake"})
    google_board = client.get("/api/board").json()

    # Google user should get the default board, not the dummy user's modified one
    assert google_board["cards"]["card-1"]["title"] != "Dummy user change"
    assert google_board["cards"]["card-1"]["title"] == "Align roadmap themes"


def test_auth_config_returns_client_id(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.main.GOOGLE_CLIENT_ID", "test-client-id.apps.googleusercontent.com")

    client = TestClient(app)
    response = client.get("/api/auth/config")
    assert response.status_code == 200
    assert response.json() == {"googleClientId": "test-client-id.apps.googleusercontent.com"}


def test_auth_config_returns_null_when_not_configured(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.main.GOOGLE_CLIENT_ID", "")

    client = TestClient(app)
    response = client.get("/api/auth/config")
    assert response.status_code == 200
    assert response.json() == {"googleClientId": None}


def test_logout_works_for_google_session(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.main.verify_google_id_token", lambda cred: "logout@gmail.com")

    client = TestClient(app)
    client.post("/api/auth/google", json={"credential": "fake"})

    me_response = client.get("/api/auth/me")
    assert me_response.status_code == 200
    assert me_response.json() == {"username": "logout@gmail.com"}

    logout_response = client.post("/api/auth/logout")
    assert logout_response.status_code == 200

    me_response = client.get("/api/auth/me")
    assert me_response.status_code == 401
