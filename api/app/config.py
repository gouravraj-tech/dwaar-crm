from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")
    env: Literal["development", "production"] = "development"
    supabase_url: str
    supabase_secret_key: str
    supabase_publishable_key: str
    telephony_webhook_secret: str
    allowed_origins: str = "http://localhost:5173"
    stt_provider: Literal["groq", "faster_whisper"] = "groq"
    groq_api_key: str = ""
    groq_llm_model: str = "llama-3.3-70b-versatile"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.8-flash"
    openrouter_api_key: str = ""
    openrouter_model: str = "openai/gpt-4o-mini"
    llm_provider_order: str = "gemini,groq,openrouter"
    recording_max_mb: int = 25
    worker_poll_seconds: float = 5
    faster_whisper_model: str = "small"

    @property
    def origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    @property
    def llm_order(self) -> list[str]:
        return [provider.strip() for provider in self.llm_provider_order.split(",") if provider.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
