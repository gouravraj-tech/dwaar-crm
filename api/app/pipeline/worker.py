import asyncio
from datetime import datetime, timezone, timedelta
from pathlib import PurePosixPath
import logging
import mimetypes
import httpx
from app.phone import last_ten, normalize_phone, mask_phone
from app.pipeline.steps import backoff_seconds, summary_payload
from app.schemas import CallEvent

log = logging.getLogger("dwaar.worker")


class CallWorker:
    def __init__(self, db, settings, stt, summarizer):
        self.db, self.settings, self.stt, self.summarizer = db, settings, stt, summarizer
        self.running = True

    async def run(self):
        while self.running:
            try:
                await self.process_one()
            except Exception as exc:
                log.error("Call queue poll failed error=%s", type(exc).__name__)
            await asyncio.sleep(self.settings.worker_poll_seconds)

    async def stop(self): self.running = False

    async def process_one(self):
        now = datetime.now(timezone.utc).isoformat()
        rows = await self.db.select("calls", {"select":"*", "status":"in.(received,downloading,transcribing,summarising)",
            "or":f"(next_attempt_at.is.null,next_attempt_at.lte.{now})", "deleted_at":"is.null", "order":"created_at.asc", "limit":"1"})
        if not rows: return False
        call = rows[0]
        call_id = call["id"]
        # Compare-and-set the selected queue version while leasing it. A second worker
        # that selected the same row cannot match the old next_attempt_at after this update.
        prior_attempt = call.get("next_attempt_at")
        lease_filter = "is.null" if prior_attempt is None else f"eq.{prior_attempt}"
        claim_filter = {"id":f"eq.{call_id}","status":f"eq.{call['status']}","next_attempt_at":lease_filter}
        lease_until = (datetime.now(timezone.utc)+timedelta(minutes=5)).isoformat()
        claimed = await self.db.update("calls", claim_filter, {"next_attempt_at":lease_until})
        if not claimed: return False
        # received -> downloading is also a visible stage transition.
        if call["status"] == "received":
            await self.db.update("calls", {"id":f"eq.{call_id}"}, {"status":"downloading","error":None})
            call["status"] = "downloading"
        try:
            lead_id = call.get("lead_id") or await self.match_or_create_lead(call.get("client_phone"), call_id)
            if not call.get("lead_id"):
                call["lead_id"] = lead_id
                await self.db.update("calls", {"id":f"eq.{call_id}"}, {"lead_id":lead_id})
            if call["status"] == "downloading":
                await self._download(call)
                await self.db.update("calls", {"id":f"eq.{call_id}"}, {"status":"transcribing","next_attempt_at":None})
                call["status"] = "transcribing"
            if call["status"] == "transcribing":
                audio = await self.db.download(call["recording_path"])
                transcript = await self.stt.transcribe(audio, PurePosixPath(call["recording_path"]).name)
                await self.db.insert("transcripts", {"call_id":call_id,"language":transcript.language,
                    "full_text":transcript.full_text,"segments":[s.model_dump() for s in transcript.segments],
                    "stt_provider":self.stt.name,"stt_model":getattr(self.stt,"model_name",self.stt.model)}, on_conflict="call_id")
                await self.db.update("calls", {"id":f"eq.{call_id}"}, {"status":"summarising","next_attempt_at":None})
                call["status"] = "summarising"
            if call["status"] == "summarising":
                tx = (await self.db.select("transcripts", {"select":"full_text","call_id":f"eq.{call_id}","limit":"1"}))[0]
                summary, provider, model = await self.summarizer.summarize(tx["full_text"])
                existing = await self.db.select("call_summaries", {"select":"call_id","call_id":f"eq.{call_id}"})
                payload = summary_payload(summary, call_id, lead_id, provider, model)
                if existing:
                    await self.db.update("call_summaries", {"call_id":f"eq.{call_id}"}, payload)
                else:
                    await self.db.insert("call_summaries", payload)
                await self._writeback(call, summary)
            return True
        except Exception as exc:
            latest = (await self.db.select("calls", {"select":"attempts,status","id":f"eq.{call_id}"}))[0]
            attempts = int(latest.get("attempts", 0)) + 1
            terminal = attempts >= 3
            status = "needs_attention" if terminal else latest.get("status", "received")
            await self.db.update("calls", {"id":f"eq.{call_id}"}, {"attempts":attempts,"status":status,
                "error":f"{latest.get('status', 'received')}: {type(exc).__name__}: processing failed", "next_attempt_at":None if terminal else
                (datetime.now(timezone.utc)+timedelta(seconds=backoff_seconds(attempts))).isoformat()})
            log.error("Call processing failed id=%s attempt=%s error=%s", call_id, attempts, type(exc).__name__)
            return False

    async def _download(self, call):
        url = call.get("recording_url")
        if not url: raise ValueError("Recording URL is missing")
        maximum = self.settings.recording_max_mb * 1024 * 1024
        async with httpx.AsyncClient(timeout=httpx.Timeout(30, connect=10), follow_redirects=False) as client:
            async with client.stream("GET", url) as response:
                response.raise_for_status()
                content_type = response.headers.get("content-type", "").split(";")[0].lower()
                if not (content_type.startswith("audio/") or content_type == "application/octet-stream"):
                    raise ValueError("Recording response is not audio")
                length = int(response.headers.get("content-length", 0))
                if length > maximum: raise ValueError("Recording exceeds configured size limit")
                chunks, size = [], 0
                async for part in response.aiter_bytes():
                    size += len(part)
                    if size > maximum: raise ValueError("Recording exceeds configured size limit")
                    chunks.append(part)
                data = b"".join(chunks)
        ext = mimetypes.guess_extension(content_type) or PurePosixPath(url.split("?")[0]).suffix or ".audio"
        now = datetime.now(timezone.utc)
        path = f"{now:%Y/%m}/{call['id']}{ext}"
        await self.db.upload(path, data, content_type)
        await self.db.update("calls", {"id":f"eq.{call['id']}"}, {"recording_path":path})
        call["recording_path"] = path

    async def match_or_create_lead(self, phone, call_id):
        normalized = last_ten(phone)
        if normalized:
            leads = await self.db.select("leads", {"select":"id,phone","deleted_at":"is.null"})
            for lead in leads:
                if last_ten(lead["phone"]) == normalized: return lead["id"]
        if not phone: return None
        masked = mask_phone(phone)
        created = await self.db.insert("leads", {"full_name":f"Unknown caller {masked}","phone":normalize_phone(phone),
            "source":"call","stage":"new","score":0})
        lead_id = created[0]["id"]
        await self.db.update("calls", {"id":f"eq.{call_id}"}, {"auto_created_lead":True})
        return lead_id

    async def _writeback(self, call, summary):
        lead_id, call_id = call["lead_id"], call["id"]
        duration = call.get("duration_seconds") or 0
        direction = call.get("direction", "outbound")
        started = call.get("started_at") or datetime.now(timezone.utc).isoformat()
        activities = await self.db.select("activities", {"select":"id","ref_id":f"eq.{call_id}","kind":"eq.call"})
        if not activities:
            await self.db.insert("activities", {"lead_id":lead_id,"kind":"call","title":f"Call · {duration} · {direction}",
                "body":summary.summary_short,"ref_id":call_id,"occurred_at":started})
        due = summary.suggested_follow_up_at
        if due:
            if due.tzinfo is None:
                from zoneinfo import ZoneInfo
                due = due.replace(tzinfo=ZoneInfo("Asia/Kolkata"))
            due_iso = due.isoformat()
            existing = await self.db.select("tasks", {"select":"id,due_at","lead_id":f"eq.{lead_id}",
                "status":"in.(open,snoozed)","deleted_at":"is.null"})
            close = any(abs((datetime.fromisoformat(t["due_at"].replace("Z", "+00:00"))-due.astimezone(timezone.utc)).total_seconds()) <= 7200 for t in existing)
            if not close:
                await self.db.insert("tasks", {"lead_id":lead_id,"title":summary.next_action or "Follow up after call",
                    "due_at":due_iso,"status":"open","channel":"call"})
        tasks = await self.db.select("tasks", {"select":"due_at","lead_id":f"eq.{lead_id}","status":"in.(open,snoozed)","deleted_at":"is.null","order":"due_at.asc","limit":"1"})
        await self.db.update("leads", {"id":f"eq.{lead_id}"}, {"next_follow_up":tasks[0]["due_at"] if tasks else None,
            "updated_at":datetime.now(timezone.utc).isoformat()})
        await self.db.update("calls", {"id":f"eq.{call_id}"}, {"status":"done","error":None,"next_attempt_at":None})
