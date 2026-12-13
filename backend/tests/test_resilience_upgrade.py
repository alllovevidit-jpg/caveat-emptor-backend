import asyncio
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

        # Area 1: Missing exchange timestamp -> timestamp_is_estimated=True, exchange_timestamp=None -> UNKNOWN (never LIVE)
        est_tick = providers.make_tick("TCS.NS", 3500.0, 3480.0, None, None, 3490.0, 3510.0, 3480.0, 100.0, 0.0)
        self.assertIsNotNone(est_tick)
        assert est_tick is not None
        self.assertIsNone(est_tick["exchange_timestamp"])
        self.assertTrue(est_tick["timestamp_is_estimated"])
        est_tick["src"] = "fyers"

        hub = live_main.MarketHub()
        now = time.time()
        with patch.object(live_main, "is_market_open", return_value=True):
            hub.ingest(est_tick)
            self.assertEqual(hub.latest["TCS.NS"]["freshness_status"], "UNKNOWN")
            self.assertIsNone(hub.latest["TCS.NS"]["quote_age_ms"])

            live_tick = {"s": "RELIANCE.NS", "ltp": 2500.0, "pc": 2480.0, "o": 2485.0, "h": 2510.0, "l": 2480.0, "v": 1000.0, "t": now, "src": "fyers"}
            hub.ingest(live_tick)
            self.assertEqual(hub.latest["RELIANCE.NS"]["freshness_status"], "LIVE")
            self.assertEqual(hub.latest["RELIANCE.NS"]["seq"], 2)

            # Area 2: Without new ticks, advancing time transitions LIVE -> STALE automatically
            changed = hub.refresh_quote_freshness(now=now + 10.0)
            self.assertTrue(any(q["s"] == "RELIANCE.NS" and q["freshness_status"] == "STALE" for q in changed))
            self.assertEqual(hub.latest["RELIANCE.NS"]["freshness_status"], "STALE")

            # DELAYED fallback must never overwrite LIVE quote
            hub.ingest({"s": "RELIANCE.NS", "ltp": 2505.0, "pc": 2480.0, "o": 2485.0, "h": 2510.0, "l": 2480.0, "v": 1000.0, "t": now + 11.0, "src": "fyers"})
            delayed_tick = {"s": "RELIANCE.NS", "ltp": 2490.0, "pc": 2480.0, "o": 2485.0, "h": 2510.0, "l": 2480.0, "v": 1000.0, "t": now + 12.0, "src": "yahoo"}
            hub.ingest(delayed_tick)
            self.assertEqual(hub.latest["RELIANCE.NS"]["provider"], "fyers")
            self.assertEqual(hub.latest["RELIANCE.NS"]["ltp"], 2505.0)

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

            # Upsert OHLCV (valid + invalid) with exchange + timeframe dedup
            upserted = store.upsert_candles(
                "INFY.NS",
                "1d",
                [
                    (now - 86400, 1480.0, 1505.0, 1475.0, 1490.0, 12000.0, True),
                    (now - 86400, 1480.0, 1505.0, 1475.0, 1490.0, 12000.0, True),  # duplicate key
                    (now, 1490.0, 1400.0, 1495.0, 1500.0, 500.0, True),  # invalid: high < low
                ],
                exchange="NSE",
            )
            self.assertEqual(upserted, 2)
            self.assertEqual(len(store.load_candles("INFY.NS", "1d", exchange="NSE")), 1)

            # Area 3: HistoryFetcher reads persisted candles across restarts without hitting provider
            fetcher = analytics.HistoryFetcher("ua", store=store)
            seed = [
                (now - (25 - k) * 86400, 100.0 + k, 102.0 + k, 99.0 + k, 100.5 + k, 1000.0, True)
                for k in range(25)
            ]
            store.upsert_candles("TCS.NS", "1d", seed, exchange="NSE")
            loaded = asyncio.run(fetcher.candles("TCS.NS", "TCS"))
            self.assertEqual(len(loaded), 25)
            self.assertEqual(len(loaded[0]), 5)  # includes open price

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

        # Area 6: Signal on bar 0 -> executes at T+1 OPEN (115.0) accounting for gap, not close (120.0)
        candles = [(1000.0 + i * 86400, 100.0, 101.0, 99.0, 100.0) for i in range(60)]
        candles[50] = (1000.0 + 50 * 86400, 100.0, 101.0, 99.0, 100.0)
        candles[51] = (1000.0 + 51 * 86400, 120.0, 121.0, 114.0, 115.0)  # gap-up open=115.0, close=120.0
        candles[52] = (1000.0 + 52 * 86400, 124.2, 125.0, 114.5, 120.5)  # +8% over 115.0 = 124.2 triggers target
        res = backtest.simulate_trade(candles, 50, cost_pct=costs["total_pct"], require_open=True)
        self.assertIsNotNone(res)
        assert res is not None
        self.assertEqual(res[1], "target")
        self.assertAlmostEqual(res[0], 8.0 - costs["total_pct"], places=3)

        # Look-ahead invariance: mutating candles after index 50 cannot alter score_at(closes, 50)
        closes_a = [c[1] for c in candles]
        closes_b = list(closes_a)
        closes_b[51] = 9999.0
        self.assertEqual(backtest.score_at(closes_a, 50), backtest.score_at(closes_b, 50))

        # Missing open rejected when require_open=True
        no_open = [(1000.0, 100.0, 101.0, 99.0), (2000.0, 105.0, 106.0, 104.0)]
        self.assertIsNone(backtest.simulate_trade(no_open, 0, require_open=True))

    def test_stuck_worker_watchdog_restarts_frozen_worker(self) -> None:
        async def _verify() -> None:
            runs = 0

            async def flaky_or_frozen() -> None:
                nonlocal runs
                runs += 1
                if runs == 1:
                    await asyncio.sleep(5.0)  # hangs without raising
                return

            live_main.hub.workers.pop("watchdog_test", None)
            await live_main.run_supervised(
                "watchdog_test",
                flaky_or_frozen,
                expected_interval=0.1,
                max_stuck_s=0.15,
                watchdog_poll_s=0.05,
            )
            self.assertEqual(runs, 2)
            hist = live_main.hub.workers["watchdog_test"]["restart_history"]
            self.assertTrue(any(item["reason"] == "stuck_timeout" for item in hist))

        asyncio.run(_verify())

    def test_fyers_disconnect_marks_stale_and_records_recovery(self) -> None:
        loop = asyncio.new_event_loop()
        try:
            feed = live_main.FyersFeed(loop)
            feed._had_disconnect = True
            feed._on_error("simulated disconnect")
            self.assertFalse(feed.connected)
            self.assertEqual(live_main.hub.fyers_recovery["connected"], False)

            # Reconnect reconciliation must preserve newer WS tick over older REST snapshot tick
            hub = live_main.MarketHub()
            now = time.time()
            with patch.object(live_main, "is_market_open", return_value=True):
                hub.ingest({"s": "TCS.NS", "ltp": 3600.0, "pc": 3550.0, "o": 3560.0, "h": 3610.0, "l": 3555.0, "v": 200.0, "t": now + 10.0, "src": "fyers"})
                hub.ingest({"s": "TCS.NS", "ltp": 3570.0, "pc": 3550.0, "o": 3560.0, "h": 3580.0, "l": 3555.0, "v": 150.0, "t": now, "src": "fyers"})
                self.assertEqual(hub.latest["TCS.NS"]["ltp"], 3600.0)
        finally:
            loop.close()

    def test_history_fetcher_selective_missing_range_fetch(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(os.path.join(tmp, "sel.db"))
            now = time.time()
            old_ts = now - 3 * 86400
            seed = [
                (old_ts - (24 - k) * 86400, 100.0 + k, 102.0 + k, 99.0 + k, 100.5 + k, 1000.0, True)
                for k in range(25)
            ]
            store.upsert_candles("RELIANCE.NS", "1d", seed, exchange="NSE")
            seen_period1: list[int | None] = []

            async def fake_yahoo(sym: str, period1: int | None = None):
                seen_period1.append(period1)
                return [(now, 2505.0, 2515.0, 2495.0, 2500.0)]

            fetcher = analytics.HistoryFetcher("ua", store=store)
            with patch.object(fetcher, "_yahoo_candles", side_effect=fake_yahoo):
                merged = asyncio.run(fetcher.candles("RELIANCE.NS", "RELIANCE"))
            self.assertEqual(seen_period1, [int(old_ts)])
            self.assertEqual(len(merged), 26)
            store.close()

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
