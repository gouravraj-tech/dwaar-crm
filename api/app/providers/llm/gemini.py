from google import genai
from google.genai import types
from app.providers.llm.base import SummaryProvider


class GeminiSummary(SummaryProvider):
    name = "gemini"
    model = "gemini-2.0-flash"
    def __init__(self, api_key: str): self.client = genai.Client(api_key=api_key)
    async def summarize_raw(self, prompt: str) -> str:
        response = await self.client.aio.models.generate_content(model=self.model, contents=prompt,
            config=types.GenerateContentConfig(response_mime_type="application/json"))
        return response.text or ""
    async def repair(self, raw: str, error: str, system: str) -> str:
        return await self.summarize_raw(system + "\nRepair this invalid JSON to match schema. Return only JSON. Validation error: " + error + "\n" + raw)
    async def summarize(self, transcript: str): return await self.summarize_raw(transcript)
