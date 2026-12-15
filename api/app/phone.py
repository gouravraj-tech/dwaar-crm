import re


def digits(raw: str | None) -> str:
    return re.sub(r"\D", "", raw or "")


def last_ten(raw: str | None) -> str:
    value = digits(raw)
    return value[-10:] if len(value) >= 10 else value


def normalize_phone(raw: str) -> str:
    """Match src/lib/format.ts: Indian ten digit numbers are stored as +91##########."""
    value = digits(raw)
    if len(value) == 10:
        return f"+91{value}"
    if len(value) == 12 and value.startswith("91"):
        return f"+{value}"
    if raw.strip().startswith("+"):
        return raw.strip()
    return f"+{value}"


def mask_phone(raw: str | None) -> str:
    value = digits(raw)
    if not value:
        return "unknown"
    return f"***{value[-4:]}"
