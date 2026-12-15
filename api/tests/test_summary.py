import pytest
from pydantic import ValidationError
from app.pipeline.steps import parse_rupees
from app.schemas import CallSummary
from app.providers.llm.fallback import FallbackSummary


def payload():
    return {"summary_short":"Client wants a 2 BHK.","summary_detailed":"Discussed requirements.",
        "requirements":{"budget_min":8000000,"budget_max":12000000,"bhk":2,"location":None,"timeline":None,"purpose":None,"funding_loan":None},
        "objections":[],"commitments":[],"sentiment":None,"buying_intent":None,"next_action":None,
        "suggested_follow_up_at":None,"key_quotes":[],"evidence":{}}


def test_lakh_crore_parsing():
    assert parse_rupees("Budget 80 lakh") == 8_000_000
    assert parse_rupees("1.2 crore") == 12_000_000


def test_summary_validation_and_sentence_limit():
    CallSummary.model_validate(payload())
    with pytest.raises(ValidationError):
        CallSummary.model_validate({**payload(), "summary_short":"One. Two. Three."})


class Provider:
    model = "fake"
    def __init__(self): self.calls = 0
    async def summarize_raw(self, prompt):
        self.calls += 1
        return "not json" if self.calls == 1 else __import__("json").dumps(payload())
    async def repair(self, raw, error, system):
        return __import__("json").dumps(payload())


@pytest.mark.asyncio
async def test_repair_retry():
    provider = Provider()
    result, name, _ = await FallbackSummary({"fake":provider}, ["fake"]).summarize("spoken facts")
    assert result.summary_short == "Client wants a 2 BHK."
    assert name == "fake" and provider.calls == 1


class RateLimitedProvider(Provider):
    async def summarize_raw(self, prompt):
        raise type("APIError", (Exception,), {"status_code":429})()


@pytest.mark.asyncio
async def test_provider_fallback_on_rate_limit():
    result, name, _ = await FallbackSummary({"first":RateLimitedProvider(), "second":Provider()},
        ["first", "second"]).summarize("spoken facts")
    assert result.summary_short == "Client wants a 2 BHK."
    assert name == "second"
