import asyncio
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.providers import YahooProvider, parse_yahoo_quotes


class YahooQuoteParserTests(unittest.TestCase):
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
