import asyncio
import os
import tempfile
from faster_whisper import WhisperModel
from app.schemas import Segment, Transcript
from app.providers.stt.base import SpeechToTextProvider


class FasterWhisperSTT(SpeechToTextProvider):
    name = "faster_whisper"
    def __init__(self, model_size: str = "small"):
        self.model = WhisperModel(model_size, device="cpu", compute_type="int8")
        self.model_name = model_size

    async def transcribe(self, audio: bytes, filename: str) -> Transcript:
        return await asyncio.to_thread(self._transcribe, audio, filename)

    def _transcribe(self, audio: bytes, filename: str) -> Transcript:
        suffix = os.path.splitext(filename)[1] or ".audio"
        with tempfile.NamedTemporaryFile(suffix=suffix) as f:
            f.write(audio); f.flush()
            segments, info = self.model.transcribe(f.name, language=None, vad_filter=True)
            items = [Segment(start=s.start, end=s.end, text=s.text.strip(), speaker=None) for s in segments]
        return Transcript(language=info.language, full_text=" ".join(s.text for s in items), segments=items)
