import logging
import json
from fastapi import APIRouter, Header, HTTPException, Request
from app.providers.telephony.fake import FakeTelephonyAdapter
from app.providers.telephony.generic import GenericTelephonyAdapter
from app.security import verify_secret

router = APIRouter()
log = logging.getLogger("dwaar.webhook")
ADAPTERS = {"fake": FakeTelephonyAdapter(), "generic": GenericTelephonyAdapter()}


@router.post("/webhooks/telephony/{provider}")
async def telephony_webhook(provider: str, request: Request, x_telephony_secret: str | None = Header(default=None)):
    settings = request.app.state.settings
    request.app.state.webhook_limiter.check(request)
    verify_secret(x_telephony_secret, settings.telephony_webhook_secret)
    adapter = ADAPTERS.get(provider)
    if not adapter: raise HTTPException(404, "Unknown telephony provider")
    try:
        raw_body = await request.body()
        if len(raw_body) > 64 * 1024: raise HTTPException(413, "Webhook payload too large")
        body = json.loads(raw_body)
        event = adapter.parse(body)
    except NotImplementedError as exc:
        raise HTTPException(501, str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(422, "Invalid telephony payload") from exc
    existing = await request.app.state.db.select("calls", {"select":"id,status","provider":f"eq.{provider}","provider_call_id":f"eq.{event.provider_call_id}"})
    if existing:
        return {"accepted":True,"duplicate":True,"call_id":existing[0]["id"]}
    status = "received" if event.recording_url else "no_recording"
    inserted = await request.app.state.db.insert("calls", {"provider":provider,"provider_call_id":event.provider_call_id,
        "direction":event.direction,"client_phone":event.client_phone,"agent_phone":event.agent_phone,
        "started_at":event.started_at.isoformat() if event.started_at else None,
        "ended_at":event.ended_at.isoformat() if event.ended_at else None,
        "duration_seconds":event.duration_seconds,"recording_url":event.recording_url,"status":status}, on_conflict="provider,provider_call_id")
    if inserted:
        return {"accepted":True,"duplicate":False,"call_id":inserted[0]["id"]}
    # Conflict ignored by PostgREST: fetch winner without reprocessing.
    rows = await request.app.state.db.select("calls", {"select":"id","provider":f"eq.{provider}","provider_call_id":f"eq.{event.provider_call_id}"})
    return {"accepted":True,"duplicate":True,"call_id":rows[0]["id"] if rows else None}
