"""Client for the internal agent API (spec 8.9). Shared-secret auth, never user JWTs."""

from __future__ import annotations

import os

import httpx
from pydantic import BaseModel


class AgentContext(BaseModel):
    twin_id: str
    creator_display_name: str
    system_prompt: str
    voice_id: str | None
    locale: str = "en"
    recent_turns: list[dict[str, str]] = []
    memories: list[str] = []
    max_seconds: int


class PersonaClient:
    def __init__(self, base_url: str | None = None, secret: str | None = None) -> None:
        self._base = base_url or os.environ["INTERNAL_API_BASE_URL"]
        self._secret = secret or os.environ["INTERNAL_API_SECRET"]
        self._http = httpx.AsyncClient(timeout=10)

    async def _post(self, path: str, payload: dict) -> dict:
        res = await self._http.post(
            f"{self._base}/internal/agent/{path}",
            json=payload,
            headers={"x-internal-secret": self._secret},
        )
        res.raise_for_status()
        return res.json()

    async def context(self, call_id: str) -> AgentContext:
        return AgentContext.model_validate(await self._post("context", {"callId": call_id}))

    async def save_turn(self, call_id: str, speaker: str, text: str) -> None:
        await self._post("turn", {"callId": call_id, "speaker": speaker, "text": text})

    async def bill(self, call_id: str, seconds: int, disclosure_played: bool) -> None:
        await self._post("bill", {"callId": call_id, "seconds": seconds, "disclosurePlayed": disclosure_played})
