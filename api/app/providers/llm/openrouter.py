import httpx
from app.providers.llm.base import SummaryProvider


class OpenRouterSummary(SummaryProvider):
    name = "openrouter"
    model = "openai/gpt-4o-mini"
    def __init__(self, api_key: str): self.key = api_key
    async def summarize_raw(self, prompt: str) -> str:
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.post("https://openrouter.ai/api/v1/chat/completions",
                headers={"Authorization": f"Bearer {self.key}"}, json={"model": self.model,
                "messages":[{"role":"user","content":prompt}],"response_format":{"type":"json_object"}})
            r.raise_for_status(); return r.json()["choices"][0]["message"]["content"]
    async def repair(self, raw: str, error: str, system: str) -> str:
        return await self.summarize_raw("Repair JSON to match schema. Return JSON only. " + error + "\n" + raw)
    async def summarize(self, transcript: str): return await self.summarize_raw(transcript)
