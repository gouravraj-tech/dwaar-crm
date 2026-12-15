# Dwaar CRM tech stack

## Frontend

- Vite, React, TypeScript
- Supabase Postgres and Auth client

## Call intelligence API (`api/`)

- Python 3.12
- FastAPI and Uvicorn
- Pydantic v2 and pydantic-settings
- httpx for Supabase REST/Storage, recording downloads, and provider calls
- Groq Whisper or local faster-whisper for transcription
- Gemini, Groq, and OpenRouter for structured call summaries with provider fallback
- pytest for tests

The API uses the existing `calls`, `transcripts`, `call_summaries`, `leads`, `tasks`, and `activities` tables. The Supabase secret key stays server-side.
