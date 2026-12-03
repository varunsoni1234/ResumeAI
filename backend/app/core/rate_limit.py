from __future__ import annotations

from collections import defaultdict, deque
import hashlib
import os
import threading
import time
from typing import Callable
from fastapi import HTTPException, Request, status

from app.core.config import get_settings


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self.enforce_in_tests: bool = False

    def clear(self) -> None:
        with self._lock:
            self._buckets.clear()

    def check(self, key: str, max_requests: int, window_seconds: int) -> tuple[bool, int]:
        """Return (allowed, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - max(1, window_seconds)
        with self._lock:
            q = self._buckets[key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= max_requests:
                oldest = q[0]
                retry_after = max(1, int((oldest + window_seconds) - now) + 1)
                return False, retry_after
            q.append(now)
            return True, 0


rate_limiter = SlidingWindowRateLimiter()


def _client_identifier(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        ip = forwarded.split(",")[0].strip()
    elif request.client and request.client.host:
        ip = request.client.host
    else:
        ip = "unknown"
    auth = request.headers.get("authorization", "")
    token_hint = hashlib.sha256(auth.encode("utf-8")).hexdigest()[:12] if auth else "anon"
    return f"{ip}:{token_hint}"


def rate_limit_dependency(
    bucket: str,
    max_requests: int = 30,
    window_seconds: int = 60,
) -> Callable[[Request], None]:
    """FastAPI dependency enforcing per-bucket sliding-window rate limits with Retry-After headers."""

    def _guard(request: Request) -> None:
        cfg = get_settings()
        if not cfg.RATE_LIMIT_ENABLED:
            return
        if os.getenv("PYTEST_CURRENT_TEST") and not rate_limiter.enforce_in_tests:
            return

        key = f"{bucket}:{_client_identifier(request)}"
        allowed, retry_after = rate_limiter.check(key, max_requests, window_seconds)
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded for {bucket}. Please retry in {retry_after}s.",
                headers={"Retry-After": str(retry_after)},
            )

    return _guard
