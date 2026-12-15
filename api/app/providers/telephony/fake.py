from app.providers.telephony.base import TelephonyAdapter
from app.schemas import CallEvent


class FakeTelephonyAdapter(TelephonyAdapter):
    """Own-format adapter for local development and integration testing."""
    def parse(self, body: dict) -> CallEvent:
        return CallEvent.model_validate(body)
