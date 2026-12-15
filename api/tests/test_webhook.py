import pytest
from types import SimpleNamespace
from fastapi import HTTPException
from app.security import verify_secret
from app.routes.webhooks import telephony_webhook


def test_secret_verification():
    verify_secret("abc", "abc")
    with pytest.raises(HTTPException) as exc:
        verify_secret("abd", "abc")
    assert exc.value.status_code == 401


class FakeDB:
    def __init__(self): self.rows=[]
    async def select(self, table, params):
        return [r for r in self.rows if r["provider"] == params["provider"].split(".",1)[1] and r["provider_call_id"] == params["provider_call_id"].split(".",1)[1]]
    async def insert(self, table, payload, on_conflict=None):
        if await self.select(table, {"provider":"eq."+payload["provider"],"provider_call_id":"eq."+payload["provider_call_id"]}): return []
        row={**payload,"id":"id-1"}; self.rows.append(row); return [row]


@pytest.mark.asyncio
async def test_webhook_idempotency():
    # Validate database uniqueness behavior used by the webhook path.
    db=FakeDB(); payload={"provider":"fake","provider_call_id":"call-1","status":"received"}
    assert (await db.insert("calls",payload,on_conflict="provider,provider_call_id"))[0]["id"] == "id-1"
    assert await db.insert("calls",payload,on_conflict="provider,provider_call_id") == []
    assert len(db.rows) == 1


class Request:
    def __init__(self, app, payload):
        self.app = app
        self.client = SimpleNamespace(host="127.0.0.1")
        self.payload = payload
    async def json(self): return self.payload
    async def body(self): return __import__("json").dumps(self.payload).encode()


@pytest.mark.asyncio
async def test_webhook_endpoint_is_idempotent():
    db = FakeDB()
    app = SimpleNamespace(state=SimpleNamespace(settings=SimpleNamespace(telephony_webhook_secret="secret"),
        webhook_limiter=SimpleNamespace(check=lambda request: None), db=db))
    request = Request(app, {"provider_call_id":"event-1","direction":"inbound","client_phone":"+919820011234",
        "recording_url":"https://example.invalid/audio.m4a"})
    first = await telephony_webhook("fake", request, "secret")
    second = await telephony_webhook("fake", request, "secret")
    assert first["duplicate"] is False
    assert second["duplicate"] is True
    assert len(db.rows) == 1
