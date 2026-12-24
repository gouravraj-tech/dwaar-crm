import json
import logging
from app.schemas import CallSummary
from app.providers.llm.base import SummaryProvider

SYSTEM_PROMPT = """Return strict JSON matching the requested schema. Write the summary in English even if the call is Hindi/Hinglish. Never invent facts; if something was not said return null or []. Only extract what the client or agent actually said. Money values are rupees as integers. Convert lakh/crore accurately. Suggested follow-up timestamps must be ISO 8601 in Asia/Kolkata or null. Evidence maps each extracted field to transcript segment start time. Include summary_short (at most two sentences), summary_detailed, requirements (budget_min, budget_max, bhk, location, timeline, purpose, funding_loan), objections, commitments ({by,text,due_hint}), sentiment, buying_intent, next_action, suggested_follow_up_at, key_quotes (at most three verbatim), evidence."""

logger = logging.getLogger(__name__)


class FallbackSummary:
    def __init__(self, providers: dict[str, SummaryProvider], order: list[str]):
        self.providers, self.order = providers, order
        self.last_provider = None

    async def summarize(self, transcript: str) -> tuple[CallSummary, str, str]:
        errors = []
        for name in self.order:
            provider = self.providers.get(name)
            if not provider:
                continue
            prompt = SYSTEM_PROMPT + "\n\nTRANSCRIPT:\n" + transcript
            try:
                raw = await provider.summarize_raw(prompt)  # provider supplies raw JSON
                try:
                    result = CallSummary.model_validate_json(raw)
                except Exception as first:
                    result = CallSummary.model_validate_json(await provider.repair(raw, str(first), SYSTEM_PROMPT))
                self.last_provider = name
                return result, name, provider.model
            except Exception as exc:
                status = getattr(exc, "status_code", getattr(exc, "code", None))
                error_type = type(exc).__name__
                logger.warning("Summary provider failed provider=%s status_code=%s error_type=%s", name, status, error_type)
                errors.append(f"{name}: {error_type}")
        raise RuntimeError("All summary providers failed: " + ", ".join(errors))
