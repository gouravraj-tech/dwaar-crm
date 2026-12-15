from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator


class CallEvent(BaseModel):
    provider_call_id: str
    direction: Literal["inbound", "outbound"] = "outbound"
    client_phone: str | None = None
    agent_phone: str | None = None
    started_at: datetime | None = None
    ended_at: datetime | None = None
    duration_seconds: int | None = Field(default=None, ge=0)
    recording_url: str | None = None


class Segment(BaseModel):
    start: float
    end: float
    text: str
    speaker: str | None = None


class Transcript(BaseModel):
    language: str | None = None
    full_text: str
    segments: list[Segment] = []


class RequirementsSuggestion(BaseModel):
    budget_min: StrictInt | None = None
    budget_max: StrictInt | None = None
    bhk: int | None = None
    location: str | None = None
    timeline: str | None = None
    purpose: Literal["end_use", "investment"] | None = None
    funding_loan: bool | None = None

    @field_validator("budget_min", "budget_max")
    @classmethod
    def budgets_are_rupees(cls, value):
        return value


class Commitment(BaseModel):
    by: Literal["agent", "client"]
    text: str
    due_hint: str | None = None


class CallSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")
    summary_short: str = Field(max_length=500)
    summary_detailed: str
    requirements: RequirementsSuggestion
    objections: list[str] = []
    commitments: list[Commitment] = []
    sentiment: str | None = None
    buying_intent: Literal["hot", "warm", "cold"] | None = None
    next_action: str | None = None
    suggested_follow_up_at: datetime | None = None
    key_quotes: list[str] = Field(default_factory=list, max_length=3)
    evidence: dict[str, float] = {}

    @field_validator("summary_short")
    @classmethod
    def max_two_sentences(cls, value: str) -> str:
        if len([p for p in value.split(".") if p.strip()]) > 2:
            raise ValueError("summary_short must be at most two sentences")
        return value
