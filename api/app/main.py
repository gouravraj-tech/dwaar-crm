import asyncio
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.config import Settings
from app.db import SupabaseDB
from app.security import RateLimiter
from app.routes import calls, dev, webhooks
from app.pipeline.worker import CallWorker
from app.providers.llm.fallback import FallbackSummary
from app.providers.llm.gemini import GeminiSummary
from app.providers.llm.groq import GroqSummary
from app.providers.llm.openrouter import OpenRouterSummary

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = Settings()
    required = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "SUPABASE_PUBLISHABLE_KEY", "TELEPHONY_WEBHOOK_SECRET"]
    missing = [name for name in required if not getattr(settings, name.lower())]
    if settings.stt_provider == "groq" and not settings.groq_api_key:
        missing.append("GROQ_API_KEY (required by STT_PROVIDER=groq)")
    if missing: raise RuntimeError("Missing required environment variables: " + ", ".join(missing))
    providers = {}
    if settings.gemini_api_key: providers["gemini"] = GeminiSummary(settings.gemini_api_key, settings.gemini_model)
    if settings.groq_api_key:
        from app.providers.llm.groq import GroqSummary
        providers["groq"] = GroqSummary(settings.groq_api_key, settings.groq_llm_model)
    if settings.openrouter_api_key: providers["openrouter"] = OpenRouterSummary(settings.openrouter_api_key, settings.openrouter_model)
    if not any(name in providers for name in settings.llm_order):
        missing.append("at least one LLM API key in LLM_PROVIDER_ORDER")
    if missing:
        raise RuntimeError("Missing required environment variables: " + ", ".join(missing))
    app.state.settings = settings
    app.state.db = SupabaseDB(settings.supabase_url, settings.supabase_secret_key)
    app.state.webhook_limiter = RateLimiter()
    summarizer = FallbackSummary(providers, settings.llm_order)
    if settings.stt_provider == "groq":
        from app.providers.stt.groq import GroqSTT
        stt = GroqSTT(settings.groq_api_key, settings.recording_max_mb * 1024 * 1024)
    else:
        from app.providers.stt.faster_whisper import FasterWhisperSTT
        stt = FasterWhisperSTT(settings.faster_whisper_model)
    worker = CallWorker(app.state.db, settings, stt, summarizer)
    app.state.worker = worker
    task = asyncio.create_task(worker.run())
    try: yield
    finally:
        await worker.stop(); task.cancel()
        try: await task
        except asyncio.CancelledError: pass
        await app.state.db.close()


app = FastAPI(title="Dwaar Call API", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[], allow_credentials=True, allow_methods=["GET", "POST", "OPTIONS"], allow_headers=["Authorization", "Content-Type", "X-Telephony-Secret"])
app.include_router(webhooks.router)
app.include_router(calls.router)
app.include_router(dev.router)


@app.middleware("http")
async def security_headers_and_cors(request: Request, call_next):
    settings = getattr(request.app.state, "settings", None)
    origin = request.headers.get("origin")
    if origin and settings and origin not in settings.origins:
        return JSONResponse({"detail":"Origin not allowed"}, status_code=403)
    if request.method == "OPTIONS" and settings and origin:
        response = JSONResponse({}, status_code=204)
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type, X-Telephony-Secret"
    else:
        response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.middleware("http")
async def request_size_limit(request: Request, call_next):
    content_length = request.headers.get("content-length")
    maximum = 30 * 1024 * 1024
    if content_length and int(content_length) > maximum:
        return JSONResponse({"detail":"Request too large"}, status_code=413)
    return await call_next(request)


@app.get("/health")
async def health(): return {"status":"ok"}
