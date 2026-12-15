from datetime import datetime, timezone
from pathlib import PurePath
from uuid import uuid4
from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from app.phone import last_ten, normalize_phone

router = APIRouter()


@router.post("/dev/simulate-call")
async def simulate_call(request: Request, audio: UploadFile = File(...), client_phone: str | None = Form(None),
                        direction: str = Form("inbound"), duration: int | None = Form(None)):
    if request.app.state.settings.env == "production": raise HTTPException(404, "Not found")
    if direction not in ("inbound", "outbound"): raise HTTPException(422, "Invalid direction")
    maximum = request.app.state.settings.recording_max_mb * 1024 * 1024
    content = await audio.read(maximum + 1)
    if len(content) > maximum: raise HTTPException(413, "Recording exceeds configured size limit")
    if not (audio.content_type or "").startswith("audio/"): raise HTTPException(415, "Audio file required")
    call_id = str(uuid4())
    now = datetime.now(timezone.utc)
    suffix = PurePath(audio.filename or "recording.m4a").suffix or ".audio"
    path = f"{now:%Y/%m}/{call_id}{suffix}"
    await request.app.state.db.upload(path, content, audio.content_type)
    inserted = await request.app.state.db.insert("calls", {"provider":"fake","provider_call_id":f"dev-{call_id}",
        "direction":direction,"client_phone":client_phone,"started_at":now.isoformat(),"duration_seconds":duration,
        "recording_path":path,"status":"transcribing"})
    return {"accepted":True,"call_id":inserted[0]["id"]}
