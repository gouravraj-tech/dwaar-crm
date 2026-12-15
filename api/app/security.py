import hmac
import time
from collections import defaultdict, deque
from fastapi import HTTPException, Request


def verify_secret(received: str | None, expected: str) -> None:
    if not received or not hmac.compare_digest(received.encode(), expected.encode()):
        raise HTTPException(status_code=401, detail="Invalid webhook secret")


class RateLimiter:
    def __init__(self, limit: int = 60, window_seconds: int = 60):
        self.limit, self.window = limit, window_seconds
        self.requests: dict[str, deque[float]] = defaultdict(deque)

    def check(self, request: Request):
        now = time.monotonic()
        queue = self.requests[request.client.host if request.client else "unknown"]
        while queue and queue[0] < now - self.window: queue.popleft()
        if len(queue) >= self.limit: raise HTTPException(status_code=429, detail="Rate limit exceeded")
        queue.append(now)


async def require_user(token: str, settings) -> dict:
    import httpx
    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.get(f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
            headers={"Authorization":f"Bearer {token}","apikey":settings.supabase_publishable_key})
    if response.status_code != 200: raise HTTPException(status_code=401, detail="Invalid bearer token")
    return response.json()
