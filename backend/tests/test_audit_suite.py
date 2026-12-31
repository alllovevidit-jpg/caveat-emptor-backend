"""
Zero-network automated regression suite for Caveat Emptor Audit Items:
  CE-004, CE-005, CE-008, CE-009, CE-010, CE-011, CE-012, CE-013, CE-016, CE-031, CE-035.
Run with:
  .venv/bin/python3 -m unittest backend/tests/test_audit_suite.py -v
"""

from __future__ import annotations

import math
import os
import tempfile
import unittest
from datetime import date, datetime, timedelta, timezone

from backend.app.analytics import build_analytics
from backend.app.backtest import DEFAULT_COST_PCT, run_backtest
from backend.app.data_integrity import (
    compute_breadth_cohorts,
    filter_finalized_candles,
    merge_daily_candles,
    normalize_session_id,
    sanitize_quote_fields,
    traded_52w_range,
)
from backend.app.market_calendar import NseTradingCalendar
from backend.app.state_store import StateStore

IST = timezone(timedelta(hours=5, minutes=30))


def _make_series(length: int = 120, crash_idx: int | None = None):
    base_ts = 1767225600
    bars = []
    p = 100.0
    for i in range(length):
        step = 0.008 if i % 3 != 0 else -0.006
        p = p * 0.60 if (crash_idx is not None and i == crash_idx) else p * (1.0 + step)
        bars.append((base_ts + i * 86400, p, p * 1.01, p * 0.99, p))
    return bars


class TestAuditSuite(unittest.TestCase):
    def test_ce004_no_future_lookahead_exclusion(self) -> None:
        clean = run_backtest({"AAA.NS": _make_series(120), "BBB.NS": _make_series(120)})
        crash = run_backtest({"AAA.NS": _make_series(120, crash_idx=95), "BBB.NS": _make_series(120)})
        # Only trailing window i=95..100 (6 bars) is masked by backward-looking bad[i-5..i]
        self.assertEqual(crash["observations"], clean["observations"] - 6)
        self.assertGreater(crash["trades"]["extreme_forward_events"], 0)

    def test_ce005_order_invariant_cohort_nav(self) -> None:
        r1 = run_backtest({"AAA.NS": _make_series(120, 95), "BBB.NS": _make_series(120), "CCC.NS": _make_series(120)})
        r2 = run_backtest({"CCC.NS": _make_series(120), "AAA.NS": _make_series(120, 95), "BBB.NS": _make_series(120)})
        self.assertGreater(r1["trades"]["n"], 0)
        self.assertEqual(r1["trades"]["total_return_pct"], r2["trades"]["total_return_pct"])
        self.assertEqual(r1["trades"]["max_drawdown_pct"], r2["trades"]["max_drawdown_pct"])
        self.assertEqual(r1["trades"]["methodology"], "equal_weight_entry_cohort_event_study")

    def test_ce008_and_ce010_breadth_reconciliation_and_cohorts(self) -> None:
        eligible = [f"S{i}.NS" for i in range(500)]
        quotes = {}
        for i in range(193):
            quotes[f"S{i}.NS"] = {"ltp": 100.0, "change_pct": 1.2, "source": "fyers", "freshness": "fresh"}
        for i in range(193, 490):
            quotes[f"S{i}.NS"] = {"ltp": 100.0, "change_pct": -0.8, "source": "yahoo", "freshness": "delayed"}
        for i in range(490, 496):
            quotes[f"S{i}.NS"] = {"ltp": 100.0, "change_pct": 0.0, "source": "yahoo", "freshness": "delayed"}
        # Extra non-universe symbol must NOT distort denominator
        quotes["EXTRA.NS"] = {"ltp": 50.0, "change_pct": 5.0, "source": "yahoo", "freshness": "delayed"}
        res = compute_breadth_cohorts(quotes, eligible)
        self.assertTrue(res["reconciled"])
        self.assertEqual(res["eligible_count"], 500)
        self.assertEqual(res["advancing"] + res["declining"] + res["unchanged"] + res["unknown"], 500)
        self.assertEqual(res["cohorts"]["fresh"], 193)
        self.assertEqual(res["cohorts"]["delayed"], 303)
        self.assertEqual(res["cohorts"]["unavailable"], 4)
        self.assertFalse(res["all_universe_live"])

    def test_ce009_nullable_fields_and_quality_flags(self) -> None:
        self.assertIsNone(sanitize_quote_fields({"symbol": "BAD", "ltp": -10}))
        self.assertIsNone(sanitize_quote_fields({"symbol": "NAN", "ltp": math.nan}))
        q = sanitize_quote_fields({"symbol": "RELIANCE.NS", "ltp": 1250.0, "volume": 0, "high": 1200.0, "low": 1240.0})
        assert q is not None
        self.assertIsNone(q["prev_close"])
        self.assertIsNone(q["change_pct"])
        self.assertEqual(q["field_quality"]["prev_close"], "missing")
        self.assertEqual(q["volume"], 0.0)
        self.assertEqual(q["field_quality"]["volume"], "observed")
        # Malformed high < low quarantined
        self.assertIsNone(q["high"])
        self.assertEqual(q["field_quality"]["high"], "invalid")

    def test_ce011_52w_traded_extremes_not_closes(self) -> None:
        # High=125, highest close=114, low=90, lowest close=95
        bars = [(1767225600 + i * 86400, 100.0, 105.0, 96.0, 100.0) for i in range(60)]
        bars[10] = (bars[10][0], 114.0, 125.0, 95.0, 102.0)
        bars[20] = (bars[20][0], 95.0, 101.0, 90.0, 98.0)
        rng = traded_52w_range(bars)
        self.assertEqual(rng["high_52w"], 125.0)
        self.assertEqual(rng["low_52w"], 90.0)
        self.assertEqual(rng["high_close_52w"], 114.0)
        self.assertEqual(rng["low_close_52w"], 95.0)
        self.assertTrue(rng["is_partial"])

        ana = build_analytics(bars, bars)
        assert ana is not None
        self.assertEqual(ana["h"], 125.0)
        self.assertEqual(ana["l"], 90.0)
        self.assertEqual(ana["hc"], 114.0)
        self.assertEqual(ana["lc"], 95.0)
        self.assertTrue(ana["p52"])

    def test_ce012_state_store_excludes_provisional_by_default(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(os.path.join(tmp, "test.db"))
            store.upsert_candles(
                "RELIANCE.NS",
                "1d",
                [
                    (1767225600.0, 100.0, 102.0, 99.0, 101.0, 100000.0, True),
                    (1767312000.0, 101.0, 103.0, 100.0, 102.0, 50000.0, False),
                ],
            )
            final_only = store.load_candles("RELIANCE.NS")
            with_prov = store.load_candles("RELIANCE.NS", include_incomplete=True)
            self.assertEqual(len(final_only), 1)
            self.assertEqual(len(with_prov), 2)
            store.close()

    def test_ar006_state_store_prune_and_checkpoint(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(os.path.join(tmp, "prune.db"))
            old_ts = 1600000000.0  # 2020 (older than 400 days)
            now_ts = datetime.now(timezone.utc).timestamp() - 86400.0
            store.upsert_candles(
                "INFY.NS",
                "1d",
                [
                    (old_ts, 100.0, 102.0, 99.0, 101.0, 100000.0, True),
                    (now_ts, 1500.0, 1520.0, 1490.0, 1510.0, 100000.0, True),
                ],
            )
            deleted = store.prune_and_checkpoint(retention_days=400)
            self.assertEqual(deleted, 1)
            remaining = store.load_candles("INFY.NS")
            self.assertEqual(len(remaining), 1)
            self.assertAlmostEqual(remaining[0]["close"], 1510.0, places=2)
            store.close()

    def test_ce013_cross_provider_same_session_dedup(self) -> None:
        # Midnight UTC (05:30 IST) and 15:30 IST on 2026-12-24 are the SAME NSE session
        ts_utc_midnight = datetime(2026, 12, 24, 0, 0, tzinfo=timezone.utc).timestamp()
        ts_ist_close = datetime(2026, 12, 24, 15, 30, tzinfo=IST).timestamp()
        self.assertEqual(normalize_session_id(ts_utc_midnight), "2026-12-24")
        self.assertEqual(normalize_session_id(ts_ist_close), "2026-12-24")
        merged, conflicts = merge_daily_candles([
            {"symbol": "TCS.NS", "ts": ts_utc_midnight, "close": 4000.0, "source": "yahoo", "is_complete": True},
            {"symbol": "TCS.NS", "ts": ts_ist_close, "close": 4010.0, "source": "fyers", "is_complete": True},
            {"symbol": "TCS.NS", "ts": ts_ist_close, "close": 4008.0, "source": "fyers", "is_complete": False},
        ])
        self.assertEqual(len(merged), 1)
        self.assertEqual(conflicts, 1)
        self.assertEqual(merged[0]["source"], "fyers")
        self.assertEqual(merged[0]["close"], 4010.0)
        self.assertEqual(len(filter_finalized_candles(merged)), 1)

    def test_ce016_cost_model_aligned(self) -> None:
        self.assertAlmostEqual(DEFAULT_COST_PCT, 0.324, delta=0.002)

    def test_ce031_calendar_2027_rollover(self) -> None:
        cal = NseTradingCalendar()
        self.assertEqual(cal.holiday_reason(date(2027, 1, 26)), "Republic Day")
        self.assertEqual(cal.holiday_reason(date(2027, 8, 15)), "Independence Day")
        self.assertEqual(cal.holiday_reason(date(2027, 10, 2)), "Mahatma Gandhi Jayanti")
        self.assertFalse(cal.is_trading_day(date(2027, 1, 26)))

    def test_ce035_paper_portfolio_golden_reconciliation(self) -> None:
        # Golden buy -> partial sell -> fee deduction reconciliation
        cash = 1_000_000.0
        buy_qty, buy_price = 100, 1000.0
        fee_buy = round(buy_qty * buy_price * (DEFAULT_COST_PCT / 200.0), 2)
        cash = round(cash - (buy_qty * buy_price + fee_buy), 2)
        sell_qty, sell_price = 40, 1100.0
        fee_sell = round(sell_qty * sell_price * (DEFAULT_COST_PCT / 200.0), 2)
        cash = round(cash + (sell_qty * sell_price - fee_sell), 2)
        realized = round((sell_price - buy_price) * sell_qty - fee_sell - (fee_buy * sell_qty / buy_qty), 2)
        rem_qty = buy_qty - sell_qty
        cost_basis_rem = round(rem_qty * buy_price + (fee_buy * rem_qty / buy_qty), 2)
        total_at_cost = round(cash + cost_basis_rem, 2)
        self.assertEqual(rem_qty, 60)
        self.assertAlmostEqual(total_at_cost, round(1_000_000.0 + realized, 2), places=2)

    def test_ce003_upstox_per_request_token_rotation(self) -> None:
        import asyncio
        from backend.app.providers import UpstoxProvider

        seen_auth: list[str] = []

        class _FakeResp:
            status_code = 200
            headers: dict = {}

            def json(self):
                return {
                    "data": {
                        "NSE_EQ:RELIANCE": {
                            "instrument_token": "NSE_EQ|INE002A01018",
                            "last_price": 1250.0,
                            "ohlc": {"open": 1240.0, "high": 1260.0, "low": 1235.0, "close": 1245.0},
                            "volume": 100000,
                            "timestamp": "2026-12-30T15:29:59+05:30",
                        }
                    }
                }

        class _FakeClient:
            async def get(self, _url, params=None, headers=None):
                seen_auth.append((headers or {}).get("Authorization", ""))
                return _FakeResp()

        prov = UpstoxProvider({"RELIANCE.NS": "NSE_EQ|INE002A01018"}, access_token="TOKEN_A")
        prov._client = _FakeClient()
        asyncio.run(prov.fetch({"RELIANCE.NS"}))
        gen_before = prov._token_generation
        prov.set_access_token("TOKEN_B")
        self.assertEqual(prov._token_generation, gen_before + 1)
        asyncio.run(prov.fetch({"RELIANCE.NS"}))
        self.assertEqual(seen_auth, ["Bearer TOKEN_A", "Bearer TOKEN_B"])

    def test_ce033_upstox_auth_failures_hard_trip_cooldown(self) -> None:
        import asyncio
        from backend.app.providers import ProviderError, UpstoxProvider

        class _FakeResp:
            def __init__(self, status_code: int) -> None:
                self.status_code = status_code
                self.headers: dict[str, str] = {}

        class _FakeClient:
            def __init__(self, status_code: int) -> None:
                self.response = _FakeResp(status_code)

            async def get(self, *_args, **_kwargs):
                return self.response

        for status_code in (401, 403):
            with self.subTest(status_code=status_code):
                prov = UpstoxProvider({"RELIANCE.NS": "NSE_EQ|INE002A01018"}, access_token="TOKEN_A")
                prov._client = _FakeClient(status_code)
                with self.assertRaises(ProviderError):
                    asyncio.run(prov.fetch({"RELIANCE.NS"}))
                self.assertEqual(prov.last_error_code, status_code)
                self.assertTrue(prov._blocked)
                self.assertEqual(prov.breaker.state, "OPEN")
                self.assertGreaterEqual(prov.cooldown_remaining(), 290)

    def test_ce033_upstox_rate_limit_honors_retry_after(self) -> None:
        import asyncio
        from backend.app.providers import ProviderError, UpstoxProvider

        class _FakeResp:
            status_code = 429
            headers = {"Retry-After": "120"}

        class _FakeClient:
            async def get(self, *_args, **_kwargs):
                return _FakeResp()

        prov = UpstoxProvider({"RELIANCE.NS": "NSE_EQ|INE002A01018"}, access_token="TOKEN_A")
        prov._client = _FakeClient()
        with self.assertRaises(ProviderError):
            asyncio.run(prov.fetch({"RELIANCE.NS"}))
        self.assertEqual(prov.last_error_code, 429)
        self.assertEqual(prov.breaker.state, "OPEN")
        self.assertGreaterEqual(prov.cooldown_remaining(), 115)

    def test_ce033_upstox_ignores_stale_generation_auth_failure(self) -> None:
        import asyncio
        from backend.app.providers import ProviderError, UpstoxProvider

        prov = UpstoxProvider({"RELIANCE.NS": "NSE_EQ|INE002A01018"}, access_token="TOKEN_A")

        class _FakeResp:
            status_code = 401
            headers: dict[str, str] = {}

        class _FakeClient:
            async def get(self, _url, params=None, headers=None):
                self.authorization = (headers or {}).get("Authorization")
                prov.set_access_token("TOKEN_B")
                return _FakeResp()

        fake_client = _FakeClient()
        prov._client = fake_client
        with self.assertRaisesRegex(ProviderError, "stale-generation"):
            asyncio.run(prov.fetch({"RELIANCE.NS"}))
        self.assertEqual(fake_client.authorization, "Bearer TOKEN_A")
        self.assertEqual(prov._access_token, "TOKEN_B")
        self.assertEqual(prov.breaker.state, "CLOSED")
        self.assertIsNone(prov.last_error_code)
        self.assertFalse(prov._blocked)

    def test_ce039_upstox_ignores_stale_generation_200_429_500(self) -> None:
        import asyncio
        from backend.app.providers import ProviderError, UpstoxProvider

        for status_code in (200, 429, 500):
            with self.subTest(status_code=status_code):
                prov = UpstoxProvider({"RELIANCE.NS": "NSE_EQ|INE002A01018"}, access_token="TOKEN_A")

                class _FakeResp:
                    headers: dict[str, str] = {"Retry-After": "120"}

                    def __init__(self, code: int) -> None:
                        self.status_code = code

                    def json(self):
                        return {
                            "data": {
                                "NSE_EQ:RELIANCE": {
                                    "instrument_token": "NSE_EQ|INE002A01018",
                                    "last_price": 1250.0,
                                    "ohlc": {"open": 1240.0, "high": 1260.0, "low": 1235.0, "close": 1245.0},
                                    "volume": 100000,
                                    "timestamp": "2026-12-30T15:29:59+05:30",
                                }
                            }
                        }

                class _FakeClient:
                    async def get(self, *_args, **_kwargs):
                        prov.set_access_token("TOKEN_B")
                        return _FakeResp(status_code)

                prov._client = _FakeClient()
                with self.assertRaisesRegex(ProviderError, "stale-generation"):
                    asyncio.run(prov.fetch({"RELIANCE.NS"}))
                self.assertEqual(prov.breaker.state, "CLOSED")
                self.assertEqual(prov.requests_failed, 0)
                self.assertEqual(prov.last_success_at, 0.0)
                self.assertIsNone(prov.last_error_code)

    def test_ce010_unknown_provider_fails_closed_in_cohorts(self) -> None:
        from backend.app.data_integrity import compute_breadth_cohorts

        res = compute_breadth_cohorts(
            {
                "A.NS": {"ltp": 100.0, "change_pct": 1.0, "source": "mystery_feed"},
                "B.NS": {"ltp": 100.0, "change_pct": -1.0, "source": "upstox", "freshness": "LIVE"},
                "C.NS": {"ltp": 100.0, "change_pct": 0.5, "source": "nse", "freshness": "MARKET_CLOSED"},
            },
            ["A.NS", "B.NS", "C.NS", "D.NS"],
        )
        self.assertTrue(res["reconciled"])
        self.assertEqual(res["cohorts"]["fresh"], 1)
        self.assertEqual(res["cohorts"]["stale"], 1)
        self.assertEqual(res["cohorts"]["unavailable"], 2)  # mystery_feed + missing D.NS
        self.assertFalse(res["all_universe_live"])

    def test_ce011_backtest_score_at_uses_traded_high_low(self) -> None:
        from backend.app.backtest import score_at

        closes = [100.0 + (i % 10) for i in range(60)]
        closes[-1] = 109.0  # near close high (109) but far below traded high (130)
        highs = [130.0 for _ in range(60)]
        lows = [90.0 for _ in range(60)]
        s_close, _ = score_at(closes, 59)  # type: ignore[misc]
        s_traded, _ = score_at(closes, 59, highs=highs, lows=lows)  # type: ignore[misc]
        self.assertGreater(s_close, s_traded)

    def test_ce029_simulate_trade_rejects_synthetic_open(self) -> None:
        from backend.app.backtest import simulate_trade

        candles = [
            (1000.0, 100.0, 102.0, 98.0, 100.0, False),
            (2000.0, 101.0, 103.0, 99.0, 101.0, True),  # synthetic open flagged
            (3000.0, 105.0, 106.0, 100.0, 101.0, False),
        ]
        self.assertIsNone(simulate_trade(candles, 0))

    def test_ce041_load_analytics_preserves_oldest_timestamp(self) -> None:
        import json
        import os
        import tempfile
        from backend.app.state_store import StateStore

        with tempfile.TemporaryDirectory() as tmp:
            db = os.path.join(tmp, "test.db")
            store = StateStore(db_path=db)
            conn = store._connect()
            old_ts = 1700000000.0
            new_ts = 1700086400.0
            conn.execute(
                "INSERT INTO analytics_snapshots (symbol, payload, updated_at) VALUES (?, ?, ?)",
                ("A.NS", json.dumps({"r": 55.0}), old_ts),
            )
            conn.execute(
                "INSERT INTO analytics_snapshots (symbol, payload, updated_at) VALUES (?, ?, ?)",
                ("B.NS", json.dumps({"r": 62.0}), new_ts),
            )
            conn.commit()
            data, oldest = store.load_analytics_with_timestamps()
            store.close()
            self.assertEqual(len(data), 2)
            self.assertEqual(oldest, old_ts)


if __name__ == "__main__":
    unittest.main()
