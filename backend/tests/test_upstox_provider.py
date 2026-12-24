import unittest
from types import SimpleNamespace

from app.providers import ProviderError, UpstoxProvider, parse_upstox_quotes


class UpstoxProviderTests(unittest.IsolatedAsyncioTestCase):
    def test_parse_upstox_quotes_equity_and_index(self):
        mapping = {
            "NSE_EQ|INE002A01018": "RELIANCE.NS",
            "NSE_INDEX|Nifty 50": "NIFTY50",
        }
        payload = {
            "status": "success",
            "data": {
                "NSE_EQ:RELIANCE": {
                    "instrument_token": "NSE_EQ|INE002A01018",
                    "last_price": 1350.5,
                    "net_change": 12.5,
                    "volume": 4500000,
                    "timestamp": "2026-12-24T15:29:59+05:30",
                    "ohlc": {"open": 1340.0, "high": 1355.0, "low": 1335.0, "close": 1338.0},
                },
                "NSE_INDEX:Nifty 50": {
                    "instrument_token": "NSE_INDEX|Nifty 50",
                    "last_price": 25500.25,
                    "net_change": 35.05,
                    "ohlc": {"open": 25480.0, "high": 25520.0, "low": 25440.0, "close": 25465.2},
                },
            },
        }
        ticks = parse_upstox_quotes(payload, mapping)
        self.assertIn("RELIANCE.NS", ticks)
        self.assertIn("NIFTY50", ticks)
        self.assertEqual(ticks["RELIANCE.NS"]["ltp"], 1350.5)
        self.assertEqual(ticks["RELIANCE.NS"]["pc"], 1338.0)
        self.assertEqual(ticks["RELIANCE.NS"]["src"], "upstox")
        self.assertEqual(ticks["NIFTY50"]["ltp"], 25500.25)

    async def test_unconfigured_provider_returns_empty_safely(self):
        provider = UpstoxProvider({"RELIANCE.NS": "NSE_EQ|INE002A01018"}, access_token="")
        self.assertFalse(provider.configured)
        got = await provider.fetch({"RELIANCE.NS"})
        self.assertEqual(got, {})

    async def test_401_trips_breaker_cleanly(self):
        class FakeClient:
            async def get(self, url, params=None):
                return SimpleNamespace(status_code=401, json=lambda: {})

            async def aclose(self):
                pass

        provider = UpstoxProvider({"RELIANCE.NS": "NSE_EQ|INE002A01018"}, access_token="expired-token")
        provider._client = FakeClient()
        with self.assertRaises(ProviderError):
            await provider.fetch({"RELIANCE.NS"})
        self.assertEqual(provider.breaker.state, "OPEN")
        self.assertGreater(provider.cooldown_remaining(), 0)


if __name__ == "__main__":
    unittest.main()
