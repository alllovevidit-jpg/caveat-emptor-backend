import asyncio
import json
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402

from app import live_main  # noqa: E402
from app.providers import NseProvider, ProviderError, YahooProvider  # noqa: E402
from app.state_store import StateStore  # noqa: E402


class _FakeResp:
    def __init__(self, status_code: int, text: str = "", headers=None, json_data=None):
        self.status_code = status_code
        self.text = text
        self.headers = headers or {}
        self._json = json_data

    def json(self):
        if self._json is None:
            raise ValueError("not json")
        return self._json


class _FakeAsyncClient:
    def __init__(self, responses):
        self._responses = list(responses)
        self.calls = []

    async def get(self, url, params=None, headers=None):
        self.calls.append((url, params, headers))
        if not self._responses:
            return _FakeResp(500)
        return self._responses.pop(0)

    async def aclose(self):
        return None


class ProviderHardeningTests(unittest.TestCase):
    def test_nse_404_and_403_treated_as_blocked_with_escalating_backoff(self):
        nse = NseProvider()
        fake = _FakeAsyncClient([
            _FakeResp(200, "<html>ok</html>"),  # warmup
            _FakeResp(404, "<html>not found</html>"),
        ])
        nse._client = fake
        with self.assertRaises(ProviderError):
            asyncio.run(nse.fetch({"RELIANCE.NS"}))
        self.assertTrue(nse.in_cooldown())
        cd1 = nse.cooldown_remaining()
        self.assertGreaterEqual(cd1, 45)
        self.assertLessEqual(cd1, 75)
        health = nse.health_dict()
        self.assertEqual(health["state"], "blocked")
        self.assertEqual(health["last_error_code"], 404)
        self.assertEqual(health["request_counts"]["failed"], 1)
        self.assertIn("/market-data/live-equity-market", fake.calls[0][0])

        # Second block escalates to ~2 minutes (120s +/- 15%)
        nse.breaker.opened_until = 0.0
        nse.breaker.state = "HALF_OPEN"
        fake._responses = [_FakeResp(200, "<html>ok</html>"), _FakeResp(403, "Access Denied")]
        with self.assertRaises(ProviderError):
            asyncio.run(nse.fetch({"RELIANCE.NS"}))
        cd2 = nse.cooldown_remaining()
        self.assertGreaterEqual(cd2, 95)
        self.assertEqual(nse.health_dict()["last_error_code"], 403)

    def test_yahoo_crumb_cooldown_and_retry_after(self):
        yahoo = YahooProvider({"RELIANCE.NS": "RELIANCE.NS"})
        fake = _FakeAsyncClient([
            _FakeResp(404, "consent"),       # fc.yahoo.com
            _FakeResp(429, "", {"Retry-After": "120"}),  # query1 getcrumb
            _FakeResp(429, "", {"Retry-After": "120"}),  # query2 getcrumb
        ])
        yahoo._client = fake
        with self.assertRaises(ProviderError):
            asyncio.run(yahoo.fetch({"RELIANCE.NS"}))
        self.assertEqual(yahoo.health_dict()["state"], "blocked")
        self.assertEqual(yahoo.health_dict()["last_error_code"], 429)

        # Even if breaker is manually reset, crumb cooldown (10 min) prevents hammering getcrumb
        yahoo.breaker.reset()
        calls_before = len(fake.calls)
        with self.assertRaises(ProviderError) as ctx:
            asyncio.run(yahoo.fetch({"RELIANCE.NS"}))
        self.assertIn("crumb cooldown", str(ctx.exception))
        self.assertEqual(len(fake.calls), calls_before)

    def test_state_store_analytics_and_static_snapshot_hydration(self):
        with tempfile.TemporaryDirectory() as tmp:
            db_path = os.path.join(tmp, "test.db")
            store = StateStore(db_path=db_path)
            saved = store.save_analytics({"TCS.NS": {"r": 55.2, "s20": 3800.0, "hist": [[1700000000, 3810.0]]}})
            self.assertEqual(saved, 1)
            loaded = store.load_analytics()
            self.assertEqual(loaded["TCS.NS"]["r"], 55.2)
            store.close()

            snap_path = os.path.join(tmp, "snapshot.json")
            with open(snap_path, "w", encoding="utf-8") as fh:
                json.dump(
                    {
                        "asOf": "2026-12-11",
                        "symbols": {
                            "INFY": {
                                "close": 1850.5,
                                "prevClose": 1840.0,
                                "open": 1842.0,
                                "high": 1860.0,
                                "low": 1835.0,
                                "volume": 1234567,
                                "ts": time.time() - 3600,
                                "rsi14": 61.4,
                                "sma20": 1810.0,
                                "h52": 1950.0,
                                "l52": 1400.0,
                            }
                        },
                    },
                    fh,
                )
            old_env = os.environ.get("SIGNALDESK_STATIC_SNAPSHOT_PATH")
            os.environ["SIGNALDESK_STATIC_SNAPSHOT_PATH"] = snap_path
            try:
                hub = live_main.MarketHub()
                count = live_main.load_static_eod_snapshot(hub)
                self.assertEqual(count, 1)
                self.assertIn("INFY.NS", hub.latest)
                self.assertEqual(hub.latest["INFY.NS"]["src"], "nse_eod")
                self.assertEqual(hub.analytics["INFY.NS"]["r"], 61.4)
            finally:
                if old_env is None:
                    os.environ.pop("SIGNALDESK_STATIC_SNAPSHOT_PATH", None)
                else:
                    os.environ["SIGNALDESK_STATIC_SNAPSHOT_PATH"] = old_env

    def test_health_data_endpoint_shape(self):
        with TestClient(live_main.app) as client:
            resp = client.get("/api/v1/health/data")
            self.assertEqual(resp.status_code, 200)
            body = resp.json()
            self.assertIn("providers", body)
            for name in ("fyers", "nse", "yahoo", "static_eod"):
                p = body["providers"][name]
                self.assertIn(p["state"], ("ok", "degraded", "blocked"))
                self.assertIn("last_success_time", p)
                self.assertIn("last_error_code", p)
                self.assertIn("request_counts", p)
                self.assertIn("symbols_covered", p)


if __name__ == "__main__":
    unittest.main()
