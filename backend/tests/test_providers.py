import asyncio
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.providers import YahooProvider, make_daily_close_tick, parse_yahoo_quotes


class YahooQuoteParserTests(unittest.TestCase):
    def test_daily_history_produces_an_explicit_delayed_close_tick(self):
        candles = [
            (1796893200.0, 100.0, 103.0, 99.0),
            (1796979600.0, 105.0, 107.0, 102.0),
        ]

        tick = make_daily_close_tick("ACME.NS", candles)

        self.assertIsNotNone(tick)
        self.assertEqual(tick["ltp"], 105.0)
        self.assertEqual(tick["pc"], 100.0)
        self.assertEqual(tick["ch"], 5.0)
        self.assertEqual(tick["t"], candles[-1][0])
        self.assertEqual(tick["src"], "yahoo")
        self.assertEqual(tick["v"], 0.0)

    def test_daily_history_without_candles_has_no_quote(self):
        self.assertIsNone(make_daily_close_tick("ACME.NS", []))

    def test_single_index_candle_uses_chart_previous_close(self):
        candles = [(1796979600.0, 14538.2, 14538.2, 14538.2)]

        tick = make_daily_close_tick("MIDCPNIFTY", candles, previous_close=14470.8)

        self.assertIsNotNone(tick)
        self.assertAlmostEqual(tick["ch"], 67.4, places=2)
        self.assertAlmostEqual(tick["chp"], 0.4658, places=4)

    def test_multiple_daily_candles_take_precedence_over_chart_metadata(self):
        candles = [
            (1796893200.0, 100.0, 103.0, 99.0),
            (1796979600.0, 105.0, 107.0, 102.0),
        ]

        tick = make_daily_close_tick("NIFTY50", candles, previous_close=80.0)

        self.assertIsNotNone(tick)
        self.assertEqual(tick["pc"], 100.0)
        self.assertEqual(tick["ch"], 5.0)
        self.assertEqual(tick["chp"], 5.0)

    def test_bse_quote_preserves_exchange_for_ui_provenance(self):
        payload = {
            "quoteResponse": {
                "result": [
                    {
                        "symbol": "BAGMANE.BO",
                        "exchange": "BSE",
                        "regularMarketPrice": 107.9,
                        "regularMarketPreviousClose": 107.41,
                        "regularMarketTime": 1796982940,
                    }
                ]
            }
        }

        quote = parse_yahoo_quotes(payload, {"BAGMANE.BO": "BAGMANE.NS"})["BAGMANE.NS"]

        self.assertEqual(quote["ex"], "BSE")

    def test_quote_client_falls_back_when_primary_crumb_host_is_rate_limited(self):
        requested = []

        class FakeHttpError(Exception):
            pass

        class FakeClient:
            async def get(self, url):
                requested.append(url)
                if url == "https://fc.yahoo.com":
                    return SimpleNamespace(status_code=404, text="")
                if url == "https://query1.finance.yahoo.com/v1/test/getcrumb":
                    return SimpleNamespace(status_code=429, text="")
                return SimpleNamespace(status_code=200, text="fallback-crumb")

        fake_httpx = SimpleNamespace(
            AsyncClient=lambda **_: FakeClient(),
            HTTPError=FakeHttpError,
        )
        provider = YahooProvider({})

        async def verify():
            with patch.dict(sys.modules, {"httpx": fake_httpx}):
                await provider._ensure_client()

        asyncio.run(verify())

        self.assertEqual(provider._quote_host, "query2.finance.yahoo.com")
        self.assertEqual(provider._crumb, "fallback-crumb")
        self.assertEqual(requested[-1], "https://query2.finance.yahoo.com/v1/test/getcrumb")


if __name__ == "__main__":
    unittest.main()
