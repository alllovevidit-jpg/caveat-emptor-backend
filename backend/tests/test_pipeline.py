import asyncio
import sys
import time
import unittest
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import live_main
from app.market_calendar import IST
from app.providers import NseProvider, ProviderError, make_tick


class PipelineReliabilityTests(unittest.TestCase):
    def test_supervised_worker_restarts_after_unexpected_crash(self):
        attempts = 0
        done = asyncio.Event()

        async def flaky_worker():
            nonlocal attempts
            attempts += 1
            if attempts == 1:
                raise RuntimeError("boom")
            done.set()
            await asyncio.sleep(10)

        async def run():
            fresh_hub = live_main.MarketHub()
            with patch.object(live_main, "hub", fresh_hub):
                task = asyncio.create_task(live_main.run_supervised("test_worker", flaky_worker))
                await asyncio.wait_for(done.wait(), timeout=5.0)
                worker_state = dict(fresh_hub.workers["test_worker"])
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass
                return worker_state

        state = asyncio.run(run())
        self.assertEqual(attempts, 2)
        self.assertEqual(state["restarts"], 1)
        self.assertIn("boom", state["last_error"])
        self.assertTrue(state["running"])

    def test_poll_cycle_retains_valid_quotes_and_marks_stale_on_failure_then_recovers(self):
        fresh_hub = live_main.MarketHub()
        now = time.time()
        today_dt = datetime.fromtimestamp(now, IST).replace(hour=10, minute=0, second=0, microsecond=0)
        current_ts = today_dt.timestamp()

        class FlakyProvider:
            name = "nse"

            def __init__(self):
                self.mode = "ok"

            async def fetch(self, wanted):
                if self.mode == "fail":
                    raise ProviderError("upstream timeout")
                if self.mode == "stale_ts":
                    old_ts = current_ts - 86400 * 2
                    return {"RELIANCE.NS": make_tick("RELIANCE.NS", 1450.0, 1440.0, 10.0, 0.69, 1445.0, 1455.0, 1438.0, 1000.0, old_ts)}
                price = 1465.0 if self.mode == "recover" else 1450.0
                return {"RELIANCE.NS": make_tick("RELIANCE.NS", price, 1440.0, price - 1440.0, None, 1445.0, 1470.0, 1438.0, 2000.0, time.time())}

        provider = FlakyProvider()
        session_open = live_main.get_market_session(today_dt)
        with (
            patch.object(live_main, "hub", fresh_hub),
            patch.object(live_main, "ALL_KEYS", {"RELIANCE.NS"}),
            patch.object(live_main, "is_market_open", return_value=True),
            patch.object(live_main, "get_market_session", return_value=session_open),
            patch.object(live_main.MarketHub, "_session_start_epoch", return_value=now - 3600),
        ):
            # 1. Initial healthy poll
            counts = asyncio.run(live_main.run_poll_cycle([provider]))
            self.assertEqual(counts, {"nse": 1})
            self.assertEqual(fresh_hub.latest["RELIANCE.NS"]["ltp"], 1450.0)
            self.assertEqual(fresh_hub.freshness_state(), "live")
            self.assertFalse(fresh_hub.is_stale())

            # 2. Provider fails -> last valid quote retained, explicitly marked stale
            provider.mode = "fail"
            counts = asyncio.run(live_main.run_poll_cycle([provider]))
            self.assertEqual(counts, {})
            self.assertEqual(fresh_hub.latest["RELIANCE.NS"]["ltp"], 1450.0)
            self.assertTrue(fresh_hub.poll_failing)
            self.assertTrue(fresh_hub.is_stale())
            self.assertEqual(fresh_hub.freshness_state(), "stale")
            self.assertIn("stale", fresh_hub.note.lower())

            # 3. Provider returns prior-session timestamp during market hours -> still marked stale
            provider.mode = "stale_ts"
            counts = asyncio.run(live_main.run_poll_cycle([provider]))
            self.assertEqual(counts, {"nse": 1})
            self.assertTrue(fresh_hub.poll_failing)
            self.assertEqual(fresh_hub.freshness_state(), "stale")

            # 4. Provider recovers with fresh current-session quote -> live again
            provider.mode = "recover"
            counts = asyncio.run(live_main.run_poll_cycle([provider]))
            self.assertEqual(counts, {"nse": 1})
            self.assertEqual(fresh_hub.latest["RELIANCE.NS"]["ltp"], 1465.0)
            self.assertFalse(fresh_hub.poll_failing)
            self.assertFalse(fresh_hub.is_stale())
            self.assertEqual(fresh_hub.freshness_state(), "live")

    def test_closed_market_provider_failure_does_not_mark_retained_session_data_stale(self):
        fresh_hub = live_main.MarketHub()
        last_close = make_tick("RELIANCE.NS", 1450.0, 1440.0, 10.0, 0.69, 1445.0, 1455.0, 1438.0, 0.0, time.time() - 86400)
        last_close["src"] = "yahoo"
        last_close["dc"] = True
        fresh_hub.ingest(last_close)

        class FailingProvider:
            name = "nse"

            async def fetch(self, _wanted):
                raise ProviderError("NSE HTTP 404")

        with (
            patch.object(live_main, "hub", fresh_hub),
            patch.object(live_main, "ALL_KEYS", {"RELIANCE.NS"}),
            patch.object(live_main, "is_market_open", return_value=False),
        ):
            counts = asyncio.run(live_main.run_poll_cycle([FailingProvider()]))

        self.assertEqual(counts, {})
        self.assertFalse(fresh_hub.poll_failing)
        self.assertFalse(fresh_hub.is_stale())
        self.assertEqual(fresh_hub.freshness_state(), "closed")
        self.assertEqual(fresh_hub.note, "")

    def test_fyers_fresh_keys_are_skipped_by_poll_cycle_to_avoid_duplicate_requests(self):
        fresh_hub = live_main.MarketHub()
        fresh_hub.fyers_configured = True
        fresh_hub.fyers_ok = True
        fresh_hub.fyers_last_tick = time.time()
        tick = make_tick("RELIANCE.NS", 1500.0, 1490.0, 10.0, 0.67, 1492.0, 1505.0, 1488.0, 5000.0, time.time())
        tick["src"] = "fyers"
        fresh_hub.ingest(tick)

        requested_sets = []

        class RecordingProvider:
            name = "nse"

            async def fetch(self, wanted):
                requested_sets.append(set(wanted))
                return {"INFY.NS": make_tick("INFY.NS", 1600.0, 1590.0, 10.0, 0.63, 1595.0, 1605.0, 1590.0, 1000.0, time.time())}

        with (
            patch.object(live_main, "hub", fresh_hub),
            patch.object(live_main, "ALL_KEYS", {"RELIANCE.NS", "INFY.NS"}),
            patch.object(live_main, "FYERS_TO_KEY", {"NSE:RELIANCE-EQ": "RELIANCE.NS"}),
            patch.object(live_main, "is_market_open", return_value=True),
        ):
            asyncio.run(live_main.run_poll_cycle([RecordingProvider()]))

        self.assertEqual(requested_sets, [{"INFY.NS"}])

    def test_nse_provider_enters_cooldown_on_403_block(self):
        provider = NseProvider()
        provider._warmed_at = time.time()

        class FakeClient:
            async def get(self, *_args, **_kwargs):
                return SimpleNamespace(status_code=403, text="blocked")

        provider._client = FakeClient()
        with self.assertRaises(ProviderError):
            asyncio.run(provider._get_json("/api/equity-stockIndices", {"index": "NIFTY 500"}))
        self.assertTrue(provider.in_cooldown())
        self.assertGreater(provider.cooldown_remaining(), 0)

    def test_websocket_delivers_snapshot_ticks_and_health_diagnostics(self):
        fresh_hub = live_main.MarketHub()
        initial_tick = make_tick("TCS.NS", 3200.0, 3180.0, 20.0, 0.63, 3185.0, 3210.0, 3175.0, 10000.0, time.time())
        initial_tick["src"] = "nse"
        fresh_hub.ingest(initial_tick)
        fresh_hub.pending.clear()
        fresh_hub.poll_source = "nse"

        async def noop_loop(*_args, **_kwargs):
            await asyncio.sleep(3600)

        with (
            patch.object(live_main, "hub", fresh_hub),
            patch.object(live_main, "refresh_official_universe", noop_loop),
            patch.object(live_main, "calendar_loop", noop_loop),
            patch.object(live_main, "extras_loop", noop_loop),
            patch.object(live_main, "index_history_loop", noop_loop),
            patch.object(live_main, "poll_loop", noop_loop),
            patch.object(live_main, "analytics_loop", noop_loop),
            patch.object(live_main, "backtest_loop", noop_loop),
        ):
            with TestClient(live_main.app) as client:
                res = client.get("/health")
                self.assertEqual(res.status_code, 200)
                body = res.json()
                self.assertIn("pipeline_status", body)
                self.assertIn("workers", body)
                self.assertIn("providers", body)
                self.assertIn("session", body)

                status_res = client.get("/api/v1/market/status")
                self.assertEqual(status_res.status_code, 200)
                self.assertGreaterEqual(status_res.json()["symbols_with_data"], 1)

                with client.websocket_connect("/ws/market") as ws:
                    hello = ws.receive_json()
                    universe = ws.receive_json()
                    snapshot = ws.receive_json()
                    self.assertEqual(hello["type"], "hello")
                    self.assertEqual(universe["type"], "universe")
                    self.assertEqual(snapshot["type"], "snapshot")
                    self.assertEqual(snapshot["data"]["TCS.NS"]["ltp"], 3200.0)

                    ws.send_json({"action": "ping"})
                    pong = None
                    for _ in range(5):
                        msg = ws.receive_json()
                        if msg.get("type") == "pong":
                            pong = msg
                            break
                    self.assertEqual(pong, {"type": "pong"})

                    updated_tick = make_tick("TCS.NS", 3225.0, 3180.0, 45.0, 1.4151, 3185.0, 3230.0, 3175.0, 12000.0, time.time())
                    updated_tick["src"] = "nse"
                    fresh_hub.ingest(updated_tick)

                    ticks_msg = None
                    for _ in range(5):
                        msg = ws.receive_json()
                        if msg.get("type") == "ticks":
                            ticks_msg = msg
                            break
                    self.assertIsNotNone(ticks_msg)
                    self.assertEqual(ticks_msg["data"][0]["ltp"], 3225.0)


if __name__ == "__main__":
    unittest.main()
