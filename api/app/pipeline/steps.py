from datetime import datetime, timezone
import re

MULTIPLIERS = {"lakh": 100_000, "lac": 100_000, "crore": 10_000_000, "cr": 10_000_000}


def parse_rupees(text: str) -> int | None:
    match = re.search(r"(?i)(\d+(?:\.\d+)?)\s*(lakh|lac|crore|cr)\b", text)
    if match:
        return int(float(match.group(1)) * MULTIPLIERS[match.group(2).lower()])
    return None


def backoff_seconds(attempt: int) -> int:
    return min(60 * (2 ** max(attempt - 1, 0)), 3600)


def suggestion_status(summary) -> str:
    req = summary.requirements.model_dump()
    return "pending" if any(value is not None for value in req.values()) else "none"


def summary_payload(summary, call_id: str, lead_id: str, provider: str, model: str) -> dict:
    followup = summary.suggested_follow_up_at
    from zoneinfo import ZoneInfo
    kolkata = ZoneInfo("Asia/Kolkata")
    if followup and followup.tzinfo is None:
        followup = followup.replace(tzinfo=kolkata)
    elif followup:
        followup = followup.astimezone(kolkata)
    return {
        "call_id": call_id, "lead_id": lead_id, "summary_short": summary.summary_short,
        "summary_detailed": summary.summary_detailed, "requirements": summary.requirements.model_dump(),
        "objections": summary.objections, "commitments": [c.model_dump() for c in summary.commitments],
        "sentiment": summary.sentiment, "buying_intent": summary.buying_intent,
        "next_action": summary.next_action,
        "suggested_follow_up_at": followup.isoformat() if followup else None,
        "key_quotes": summary.key_quotes, "evidence": summary.evidence,
        "suggestion_status": suggestion_status(summary), "llm_provider": provider, "llm_model": model,
    }
