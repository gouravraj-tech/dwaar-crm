# Dwaar Call API

Python service for receiving telephony webhooks, recording audio in the private Supabase `call-recordings` bucket, and processing transcripts and call intelligence. It uses the existing database schema and does not require migrations.

## Setup

Use Python 3.12 specifically:

```bash
cd api
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Fill `.env` locally with the Supabase URL and server-only secret key, publishable key, telephony shared secret, and whichever provider keys you use. Never expose `SUPABASE_SECRET_KEY` to the frontend. `faster_whisper` downloads its selected model the first time it runs.

## Run

```bash
cd api
source .venv/bin/activate
uvicorn app.main:app --reload --port 8000
```

Health check: `GET http://localhost:8000/health`.

The `fake` webhook expects the `CallEvent` JSON shape and `X-Telephony-Secret` header. `generic` deliberately returns 501 until a real telephony vendor is selected and mapped.

## Simulate a call (development only)

```bash
# Run from the repository root.
curl -X POST http://localhost:8000/dev/simulate-call \
  -F "audio=@api/samples/sample_call.m4a;type=audio/mp4" \
  -F "client_phone=+919820011234" \
  -F "direction=inbound" \
  -F "duration=120"
```

The endpoint is hidden with 404 when `ENV=production`. The worker picks up the uploaded audio asynchronously.

## Tests

```bash
cd api
source .venv/bin/activate
pytest
```

## Configuration

See `.env.example` for every supported setting. `STT_PROVIDER` is `groq` or `faster_whisper`; local model size is selected by `FASTER_WHISPER_MODEL` (default `small`). LLM fallback order is controlled by `LLM_PROVIDER_ORDER`.
