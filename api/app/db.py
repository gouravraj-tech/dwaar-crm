from datetime import datetime, timezone
from typing import Any
from urllib.parse import quote
import httpx


class SupabaseDB:
    def __init__(self, url: str, secret_key: str):
        self.url = url.rstrip("/")
        self.key = secret_key
        self.client = httpx.AsyncClient(timeout=20, headers={
            "apikey": secret_key, "Authorization": f"Bearer {secret_key}",
            "Content-Type": "application/json", "Prefer": "return=representation",
        })

    async def close(self):
        await self.client.aclose()

    async def select(self, table: str, params: dict[str, str]) -> list[dict[str, Any]]:
        response = await self.client.get(f"{self.url}/rest/v1/{table}", params=params)
        response.raise_for_status()
        return response.json()

    async def insert(self, table: str, payload: dict[str, Any], *, on_conflict: str | None = None) -> list[dict[str, Any]]:
        params = {"on_conflict": on_conflict} if on_conflict else None
        headers = {"Prefer": "return=representation" + (",resolution=ignore-duplicates" if on_conflict else "")}
        response = await self.client.post(f"{self.url}/rest/v1/{table}", params=params, headers=headers, json=payload)
        response.raise_for_status()
        return response.json()

    async def update(self, table: str, filters: dict[str, str], payload: dict[str, Any]) -> list[dict[str, Any]]:
        response = await self.client.patch(f"{self.url}/rest/v1/{table}", params=filters, json=payload)
        response.raise_for_status()
        return response.json()

    async def upload(self, path: str, data: bytes, content_type: str) -> None:
        encoded = quote(path, safe="/")
        response = await self.client.post(f"{self.url}/storage/v1/object/call-recordings/{encoded}",
            content=data, headers={"Content-Type": content_type, "x-upsert": "true"})
        response.raise_for_status()

    async def download(self, path: str) -> bytes:
        response = await self.client.get(f"{self.url}/storage/v1/object/call-recordings/{quote(path, safe='/')}")
        response.raise_for_status()
        return response.content


def utcnow() -> datetime:
    return datetime.now(timezone.utc)
