import io
import asyncio
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from groq import AsyncGroq
from app.schemas import Segment, Transcript
from app.providers.stt.base import SpeechToTextProvider


class GroqSTT(SpeechToTextProvider):
    name = "groq"
    model = "whisper-large-v3-turbo"

    def __init__(self, api_key: str, max_bytes: int = 25 * 1024 * 1024):
        self.client = AsyncGroq(api_key=api_key)
        self.max_bytes = min(max_bytes, 24 * 1024 * 1024)

    async def transcribe(self, audio: bytes, filename: str) -> Transcript:
        # Split oversized recordings by media time with ffmpeg so each upload remains
        # a decodable audio file. Chunks overlap by one second and timestamps are offset.
        chunks = await asyncio.to_thread(self._make_chunks, audio, filename) if len(audio) > self.max_bytes else [(audio, 0.0)]
        results = []
        language = None
        for chunk, offset in chunks:
            result = await self.client.audio.transcriptions.create(
                file=(filename, io.BytesIO(chunk)), model=self.model,
                response_format="verbose_json", language=None,
            )
            language = language or getattr(result, "language", None)
            text = result.text or ""
            pieces = list(getattr(result, "segments", []) or [])
            for item in pieces:
                value = item if isinstance(item, dict) else item.model_dump()
                results.append(Segment(start=float(value.get("start", 0)) + offset,
                    end=float(value.get("end", 0)) + offset, text=value.get("text", "").strip()))
            if not pieces and text:
                results.append(Segment(start=offset, end=offset, text=text))
        return Transcript(language=language, full_text=" ".join(s.text for s in results), segments=results)

    def _make_chunks(self, audio: bytes, filename: str) -> list[tuple[bytes, float]]:
        if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
            raise RuntimeError("ffmpeg is required to chunk recordings over the Groq upload limit")
        suffix = Path(filename).suffix or ".audio"
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / ("source" + suffix)
            source.write_bytes(audio)
            probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1", str(source)], capture_output=True, text=True, check=True)
            duration = float(probe.stdout.strip())
            count = max(2, (len(audio) + self.max_bytes - 1) // self.max_bytes)
            chunk_seconds = max(30, duration / count)
            chunks = []
            start = 0.0
            index = 0
            while start < duration:
                output = Path(directory) / f"chunk-{index:04d}.m4a"
                subprocess.run(["ffmpeg", "-v", "error", "-ss", str(max(0, start - (1 if index else 0))),
                    "-i", str(source), "-t", str(chunk_seconds + (1 if index else 0)), "-vn", "-c:a", "aac",
                    "-b:a", "96k", str(output)], capture_output=True, check=True)
                chunk = output.read_bytes()
                if len(chunk) > self.max_bytes:
                    raise RuntimeError("Audio chunk exceeds Groq upload limit")
                chunks.append((chunk, max(0, start - (1 if index else 0))))
                start += chunk_seconds
                index += 1
            return chunks
