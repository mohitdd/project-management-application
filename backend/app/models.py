from typing import Literal, TypedDict

from pydantic import BaseModel, Field, model_validator


class SessionRecord(TypedDict):
    username: str
    created_at: float


class LoginRequest(BaseModel):
    username: str
    password: str


class GoogleLoginRequest(BaseModel):
    credential: str


class CardPayload(BaseModel):
    id: str = Field(min_length=1)
    title: str = Field(min_length=1)
    details: str


class ColumnPayload(BaseModel):
    id: str = Field(min_length=1)
    title: str = Field(min_length=1)
    cardIds: list[str]


class BoardPayload(BaseModel):
    columns: list[ColumnPayload]
    cards: dict[str, CardPayload]

    @model_validator(mode="after")
    def validate_references(self) -> "BoardPayload":
        for card_key, card in self.cards.items():
            if card.id != card_key:
                raise ValueError("Card key must match card.id")

        referenced_card_ids = {
            card_id for column in self.columns for card_id in column.cardIds
        }
        missing_cards = sorted(card_id for card_id in referenced_card_ids if card_id not in self.cards)
        if missing_cards:
            raise ValueError("All column cardIds must exist in cards")

        return self


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str = Field(min_length=1)


class AIChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1)
    board: BoardPayload


class StructuredAIResponse(BaseModel):
    assistantMessage: str = Field(min_length=1)
    boardUpdate: BoardPayload | None = None
