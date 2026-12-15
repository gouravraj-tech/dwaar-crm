from app.providers.telephony.base import TelephonyAdapter
from app.schemas import CallEvent


class GenericTelephonyAdapter(TelephonyAdapter):
    """Provider mapping skeleton. Complete field mapping after choosing the vendor."""
    def parse(self, body: dict) -> CallEvent:
        raise NotImplementedError("Map the selected provider's webhook payload to CallEvent")
