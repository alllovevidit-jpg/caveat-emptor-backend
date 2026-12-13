import os
import sys
import tempfile
import time
import unittest
from datetime import datetime
from unittest.mock import patch

from fastapi.testclient import TestClient

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "app"))

import analytics  # noqa: E402
import backtest  # noqa: E402
import live_main  # noqa: E402
import providers  # noqa: E402
from market_calendar import IST  # noqa: E402
from state_store import StateStore  # noqa: E402


class ResilienceUpgradeTests(unittest.TestCase):
    def test_circuit_breaker_closed_open_half_open_recovery(self) -> None:
        cb = providers.CircuitBreaker("nse", failure_threshold=2, cooldown_seconds=5.0)
        self.assertEqual(cb.state, "CLOSED")
        self.assertTrue(cb.allow_request())

        cb.record_failure("err1")
        self.assertEqual(cb.state, "CLOSED")
        cb.record_failure("err2")
        self.assertEqual(cb.state, "OPEN")
        self.assertFalse(cb.allow_request())

        # Simulate cooldown expiry -> HALF_OPEN allows 1 probe, then closes on success
        cb.opened_until = time.time() - 1.0
        self.assertTrue(cb.allow_request())
        self.assertEqual(cb.state, "HALF_OPEN")
        self.assertFalse(cb.allow_request())
        cb.record_success()
        self.assertEqual(cb.state, "CLOSED")
        self.assertEqual(cb.fail_streak, 0)

    def test_freshness_state_machine_and_ingest_validation(self) -> None:
        self.assertEqual(providers.compute_freshness_status("fyers", 2_000, True), "LIVE")
        self.assertEqual(providers.compute_freshness_status("fyers", 8_000, True), "STALE")
        self.assertEqual(providers.compute_freshness_status("nse", 30_000, True), "NEAR_REAL_TIME")
        self.assertEqual(providers.compute_freshness_status("nse", 70_000, True), "STALE")
        self.assertEqual(providers.compute_freshness_status("yahoo", 1_000, True), "DELAYED")
        self.assertEqual(providers.compute_freshness_status("nse", 1_000, False), "MARKET_CLOSED")

        # Invalid ticks rejected: high < low, negative volume, non-positive price
        self.assertIsNone(providers.make_tick("TCS.NS", 0.0, 100.0, None, None, 100.0, 105.0, 95.0, 10.0, time.time()))
        self.assertIsNone(providers.make_tick("TCS.NS", 100.0, 100.0, None, None, 100.0, 90.0, 95.0, 10.0, time.time()))
        self.assertIsNone(providers.make_tick("TCS.NS", 100.0, 100.0, None, None, 100.0, 105.0, 95.0, -5.0, time.time()))

        hub = live_main.MarketHub()
        now = time.time()
        with patch.object(live_main, "is_market_open", return_value=True):
            live_tick = {"s": "RELIANCE.NS", "ltp": 2500.0, "pc": 2480.0, "o": 2485.0, "h": 2510.0, "l": 2480.0, "v": 1000.0, "t": now, "src": "fyers"}
            hub.ingest(live_tick)
            self.assertEqual(hub.latest["RELIANCE.NS"]["freshness_status"], "LIVE")
            self.assertEqual(hub.latest["RELIANCE.NS"]["seq"], 1)

            # DELAYED fallback must never overwrite LIVE quote
            delayed_tick = {"s": "RELIANCE.NS", "ltp": 2490.0, "pc": 2480.0, "o": 2485.0, "h": 2510.0, "l": 2480.0, "v": 1000.0, "t": now + 1, "src": "yahoo"}
            hub.ingest(delayed_tick)
            self.assertEqual(hub.latest["RELIANCE.NS"]["provider"], "fyers")
            self.assertEqual(hub.latest["RELIANCE.NS"]["ltp"], 2500.0)

    def test_sqlite_wal_persistence_and_warm_restart_recovery(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            db_path = os.path.join(tmp, "state.db")
            store = StateStore(db_path)
            mode = store._connect().execute("PRAGMA journal_mode;").fetchone()[0]
            self.assertEqual(mode.lower(), "wal")

            now = time.time()
            saved = store.save_quotes({
                "INFY.NS": {"s": "INFY.NS", "ltp": 1500.0, "pc": 1490.0, "t": now, "src": "nse", "freshness_status": "NEAR_REAL_TIME"}
            })
            self.assertEqual(saved, 1)

            # Upsert OHLCV (valid + invalid)
            upserted = store.upsert_candles("INFY.NS", "1d", [
                (now - 86400, 1480.0, 1505.0, 1475.0, 1490.0, 12000.0, True),
                (now, 1490.0, 1400.0, 1495.0, 1500.0, 500.0, True),  # invalid: high < low
            ])
            self.assertEqual(upserted, 1)
            self.assertEqual(len(store.load_candles("INFY.NS", "1d")), 1)

            hub2 = live_main.MarketHub()
            with patch.object(live_main, "is_market_open", return_value=True):
                restored = hub2.restore_from_store(store)
            self.assertEqual(restored, 1)
            self.assertEqual(hub2.latest["INFY.NS"]["freshness_status"], "STALE")
            store.close()

    def test_ohlcv_incomplete_candle_and_gap_detection(self) -> None:
        base_dt = datetime(2026, 12, 10, 15, 30, tzinfo=IST).timestamp()
        candles = [
            (base_dt + i * 86400, 100.0 + i, 102.0 + i, 99.0 + i)
            for i in range(21)
        ]
        # During open market on last candle's date, last forming candle is stripped
        stripped, had_incomplete = analytics.strip_incomplete_session_candle(
            candles, market_open=True, now_ts=candles[-1][0]
        )
        self.assertTrue(had_incomplete)
        self.assertEqual(len(stripped), 20)

        # Flat price RSI returns neutral 50.0 (no zero-division error)
        self.assertEqual(analytics.rsi_wilder([100.0] * 20), 50.0)

        # Gap detection flags skipped weekday
        d1 = datetime(2026, 12, 7, 15, 30, tzinfo=IST).timestamp()  # Monday
        d3 = datetime(2026, 12, 9, 15, 30, tzinfo=IST).timestamp()  # Wednesday (Tue missing)
        gaps = analytics.detect_trading_gaps([(d1, 100.0, 101.0, 99.0), (d3, 102.0, 103.0, 101.0)])
        self.assertEqual(gaps, ["2026-12-08"])

    def test_backtest_no_lookahead_and_indian_costs(self) -> None:
        costs = backtest.indian_cost_breakdown()
        self.assertGreater(costs["total_pct"], 0.25)
        self.assertIn("stt_pct", costs)
        self.assertIn("gst_pct", costs)

        # Signal on bar 0 -> enters on bar 1 price (120.0), exits on bar 22 target
        candles = [(1000.0 + i * 86400, 100.0, 101.0, 99.0) for i in range(25)]
        candles[0] = (1000.0, 100.0, 101.0, 99.0)
        candles[1] = (186400.0, 120.0, 121.0, 119.0)  # T+1 entry should be 120, NOT 100!
        candles[2] = (272800.0, 129.6, 130.0, 119.5)  # +8% over 120 triggers target
        res = backtest.simulate_trade(candles, 0, cost_pct=costs["total_pct"])
        self.assertIsNotNone(res)
        assert res is not None
        self.assertEqual(res[1], "target")
        self.assertAlmostEqual(res[0], 8.0 - costs["total_pct"], places=3)

    def test_diagnostics_endpoint_and_ws_resync(self) -> None:
        with patch.object(live_main, "poll_loop", return_value=None), patch.object(
            live_main, "analytics_loop", return_value=None
        ), patch.object(live_main, "backtest_loop", return_value=None), patch.object(
            live_main, "extras_loop", return_value=None
        ), patch.object(live_main, "index_history_loop", return_value=None), patch.object(
            live_main, "calendar_loop", return_value=None
        ), patch.object(live_main, "refresh_official_universe", return_value=None):
            with TestClient(live_main.app) as client:
                diag = client.get("/diagnostics")
                self.assertEqual(diag.status_code, 200)
                body = diag.json()
                self.assertIn("circuit_breakers", body)
                self.assertIn("nse", body["circuit_breakers"])
                self.assertIn("yahoo", body["circuit_breakers"])
                self.assertIn("websocket", body)
                self.assertIn("jobs", body)

                with client.websocket_connect("/ws/market") as ws:
                    hello = ws.receive_json()
                    self.assertEqual(hello["type"], "hello")
                    self.assertIn("seq", hello)
                    _universe = ws.receive_json()
                    ws.send_json({"action": "resync", "symbols": ["TCS.NS"], "last_seq": 0})
                    snap = ws.receive_json()
                    self.assertEqual(snap["type"], "snapshot")
                    self.assertIn("seq", snap)


if __name__ == "__main__":
    unittest.main()
