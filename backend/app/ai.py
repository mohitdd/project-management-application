import json
import os

import httpx
from fastapi import HTTPException
from pydantic import ValidationError

from app.models import ChatMessage, StructuredAIResponse

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "openai/gpt-oss-120b")


def get_openrouter_api_key() -> str:
    api_key = os.getenv("OPENROUTER_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(status_code=503, detail="AI service unavailable: missing OPENROUTER_API_KEY")
    return api_key


def _call_openrouter(messages: list[dict[str, str]]) -> str:
    api_key = get_openrouter_api_key()
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": OPENROUTER_MODEL,
        "messages": messages,
        "temperature": 0,
    }

    try:
        response = httpx.post(OPENROUTER_URL, headers=headers, json=payload, timeout=30.0)
    except httpx.HTTPError as error:
        raise HTTPException(status_code=503, detail="AI service unavailable") from error

    if response.status_code in (401, 403):
        raise HTTPException(status_code=503, detail="AI service unavailable: invalid OPENROUTER_API_KEY")
    if response.status_code >= 400:
        raise HTTPException(status_code=503, detail="AI service unavailable")

    try:
        body = response.json()
    except Exception as exc:
        raise HTTPException(status_code=503, detail="AI service unavailable: malformed response") from exc

    content = body.get("choices", [{}])[0].get("message", {}).get("content")
    if not isinstance(content, str):
        raise HTTPException(status_code=503, detail="AI service unavailable: malformed AI output")
    return content


def parse_json_object(text: str) -> dict[str, object]:
    content = text.strip()
    if content.startswith("```"):
        lines = content.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        content = "\n".join(lines).strip()
        if content.lower().startswith("json"):
            content = content[4:].strip()

    parsed = json.loads(content)
    if not isinstance(parsed, dict):
        raise ValueError("Expected top-level JSON object")
    return parsed


def request_openrouter_math_check(prompt: str) -> str:
    messages = [
        {
            "role": "system",
            "content": "You are a calculator. Reply with exactly one token: 4",
        },
        {"role": "user", "content": prompt},
    ]
    content = _call_openrouter(messages)
    return content.strip()


def request_openrouter_structured_response(
    messages: list[ChatMessage],
    board: dict[str, object],
) -> StructuredAIResponse:
    instructions = (
        "You are an assistant for a kanban board app. "
        "Return ONLY valid JSON with this exact shape: "
        '{"assistantMessage":"string","boardUpdate":null|{"columns":[...],"cards":{...}}}. '
        "If no board change is needed, set boardUpdate to null. "
        "Do not include markdown, code fences, or extra keys."
    )
    context_payload = {
        "conversation": [message.model_dump() for message in messages],
        "currentBoard": board,
    }

    ai_messages = [
        {
            "role": "system",
            "content": instructions,
        },
        {
            "role": "user",
            "content": json.dumps(context_payload, ensure_ascii=False),
        },
    ]

    content = _call_openrouter(ai_messages)

    try:
        parsed = parse_json_object(content)
        return StructuredAIResponse.model_validate(parsed)
    except (json.JSONDecodeError, ValueError, ValidationError) as error:
        raise HTTPException(status_code=503, detail="AI service unavailable: malformed AI output") from error


def run_ai_connectivity_test() -> str:
    result = request_openrouter_math_check("2+2")
    if result != "4":
        raise HTTPException(status_code=503, detail="AI service unavailable")
    return result
