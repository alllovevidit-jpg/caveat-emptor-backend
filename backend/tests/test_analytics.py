import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.analytics import HistoryFetcher


class HistoryFetcherTests(unittest.IsolatedAsyncioTestCase):
    async def test_yahoo_chart_previous_close_is_cached_for_index_quote_fallback(self):
        payload = {
            "chart": {
                "result": [
                    {
                        "timestamp": [1796979600],
                        "meta": {"chartPreviousClose": 14470.8},
                        "indicators": {
                            "quote": [
                                {
                                    "close": [14538.2],
                                    "high": [14538.2],
                                    "low": [14538.2],
                                }
                            ]
                        },
                    }
                ]
            }
        }

        class FakeClient:
            async def get(self, *_args, **_kwargs):
                return SimpleNamespace(status_code=200, json=lambda: payload)

        fetcher = HistoryFetcher("test-agent")
        fetcher._client = FakeClient()

        candles = await fetcher._yahoo_candles("NIFTY_MID_SELECT.NS")

        self.assertEqual(len(candles), 1)
        self.assertEqual(fetcher.previous_close_cache["NIFTY_MID_SELECT.NS"], 14470.8)

    async def test_history_with_twenty_or_more_candles_produces_indicators(self):
        candles = [
            (float(index * 86400), 100.0 + index / 10, 101.0 + index / 10, 99.0 + index / 10, 99.8 + index / 10)
            for index in range(145)
        ]
        fetcher = HistoryFetcher("test-agent")
        fetcher._yahoo_candles = AsyncMock(return_value=candles)

        result = await fetcher.fetch_many({"BAGMANE.NS": "BAGMANE.BO"}, gap=0)

        self.assertIn("BAGMANE.NS", result)
        self.assertIsNotNone(result["BAGMANE.NS"]["s20"])
        self.assertIsNotNone(result["BAGMANE.NS"]["atr"])
        self.assertEqual(len(result["BAGMANE.NS"]["hist"]), 90)
        self.assertEqual(fetcher.insufficient_history, {})

    async def test_rr_series_is_requested_and_short_history_is_not_reported_as_analytics(self):
        requests = []

        async def nse_get(path, params):
            requests.append((path, params))
            return {
                "data": [
                    {
                        "CH_TIMESTAMP": "11-Dec-2026",
                        "CH_CLOSING_PRICE": "107.90",
                        "CH_TRADE_HIGH_PRICE": "107.90",
                        "CH_TRADE_LOW_PRICE": "106.61",
                    }
                ]
            }

        fetcher = HistoryFetcher("test-agent", nse_get=nse_get)
        fetcher._yahoo_candles = AsyncMock(return_value=[])

        result = await fetcher.fetch_many(
            {"BAGMANE.NS": "BAGMANE.BO"},
            gap=0,
            series_by_key={"BAGMANE.NS": "RR"},
        )

        self.assertEqual(result, {})
        self.assertEqual(requests[0][0], "/api/historical/cm/equity")
        self.assertEqual(requests[0][1]["symbol"], "BAGMANE")
        self.assertEqual(requests[0][1]["series"], '["RR"]')
        self.assertEqual(fetcher.insufficient_history, {"BAGMANE.NS": 1})
        self.assertIn("1/20 daily candles", fetcher.last_error)


if __name__ == "__main__":
    unittest.main()
