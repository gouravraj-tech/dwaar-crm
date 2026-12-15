from groq import AsyncGroq
from app.providers.llm.base import SummaryProvider


class GroqSummary(SummaryProvider):
    name = "groq"
    model = "llama-3.3-70b-versatile"
    def __init__(self, api_key: str): self.client = AsyncGroq(api_key=api_key)
    async def summarize_raw(self, prompt: str) -> str:
        r = await self.client.chat.completions.create(model=self.model,
            messages=[{"role":"system","content":"Return only strict JSON."},{"role":"user","content":prompt}],
            response_format={"type":"json_object"})
        return r.choices[0].message.content or ""
    async def repair(self, raw: str, error: str, system: str) -> str:
        return await self.summarize_raw("Repair invalid JSON only. " + error + "\n" + raw)
    async def summarize(self, transcript: str): return await self.summarize_raw(transcript)
