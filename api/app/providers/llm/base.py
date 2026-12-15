from abc import ABC, abstractmethod
from app.schemas import CallSummary


class SummaryProvider(ABC):
    name = "base"
    model = "unknown"

    @abstractmethod
    async def summarize(self, transcript: str) -> CallSummary: ...
