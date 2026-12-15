from abc import ABC, abstractmethod
from app.schemas import Transcript


class SpeechToTextProvider(ABC):
    name = "base"
    model = "unknown"

    @abstractmethod
    async def transcribe(self, audio: bytes, filename: str) -> Transcript: ...
