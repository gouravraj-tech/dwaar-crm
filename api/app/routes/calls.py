from fastapi import APIRouter, Depends, Header, HTTPException, Request
from app.security import require_user

router = APIRouter()


@router.post("/calls/{call_id}/retry")
async def retry_call(call_id: str, request: Request, authorization: str | None = Header(default=None)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Bearer token required")
    await require_user(authorization[7:], request.app.state.settings)
    rows = await request.app.state.db.select("calls", {"select":"id,status,error","id":f"eq.{call_id}"})
    if not rows: raise HTTPException(404, "Call not found")
    if rows[0]["status"] != "needs_attention": raise HTTPException(409, "Call is not awaiting retry")
    failed_step = (rows[0].get("error") or "received:").split(":", 1)[0]
    if failed_step not in {"received", "downloading", "transcribing", "summarising"}: failed_step = "received"
    await request.app.state.db.update("calls", {"id":f"eq.{call_id}"}, {"status":failed_step,"attempts":0,
        "next_attempt_at":None,"error":None})
    return {"accepted":True,"call_id":call_id}
