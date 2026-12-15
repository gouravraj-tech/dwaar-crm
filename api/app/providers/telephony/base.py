from abc import ABC, abstractmethod
from typing import Any
from app.schemas import CallEvent


class TelephonyAdapter(ABC):
    @abstractmethod
    def parse(self, body: dict[str, Any]) -> CallEvent: ...
