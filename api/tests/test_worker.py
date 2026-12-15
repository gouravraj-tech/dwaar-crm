import pytest
from app.pipeline.steps import backoff_seconds
from app.pipeline.worker import CallWorker


def test_backoff():
    assert backoff_seconds(1) == 60
    assert backoff_seconds(3) == 240


class DB:
    def __init__(self): self.updated=[]
    async def select(self, table, params):
        if table == "calls": return [{"id":"c1","attempts":2,"status":"transcribing","recording_path":"x"}]
        return []
    async def update(self, table, filters, payload): self.updated.append((table,payload)); return [payload]


class Settings: recording_max_mb=10; worker_poll_seconds=1


@pytest.mark.asyncio
async def test_third_failure_needs_attention():
    db=DB()
    worker=CallWorker(db,Settings(),None,None)
    async def broken(call): raise ValueError("bad recording")
    worker._download=broken
    await worker.process_one()
    call_updates=[payload for table,payload in db.updated if table == "calls"]
    assert call_updates[-1]["attempts"] == 3
    assert call_updates[-1]["status"] == "needs_attention"
    assert call_updates[-1]["next_attempt_at"] is None
