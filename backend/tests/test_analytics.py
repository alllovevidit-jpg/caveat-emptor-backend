import sys
import unittest
from pathlib import Path
from unittest.mock import AsyncMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.analytics import HistoryFetcher


class HistoryFetcherTests(unittest.IsolatedAsyncioTestCase):
    async def test_history_with_twenty_or_more_candles_produces_indicators(self):
        candles = [
            (float(index * 86400), 100.0 + index / 10, 101.0 + index / 10, 99.0 + index / 10)
            for index in range(145)
        ]
        fetcher = HistoryFetcher("test-agent")
        fetcher._yahoo_candles = AsyncMock(return_value=candles)

        result = await fetcher.fetch_many({"BAGMANE.NS": "BAGMANE.BO"}, gap=0)

        self.assertIn("BAGMANE.NS", result)
        self.assertIsNotNone(result["BAGMANE.NS"]["s20"])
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
