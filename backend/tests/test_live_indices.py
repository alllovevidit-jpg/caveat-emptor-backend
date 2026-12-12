import asyncio
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import live_main
from app.providers import YAHOO_INDEX_SYMBOLS


class IndexHistoryFallbackTests(unittest.TestCase):
    def test_closed_market_history_populates_all_index_quotes(self):
        candles = [
            (1796893200.0, 100.0, 103.0, 99.0),
            (1796979600.0, 105.0, 107.0, 102.0),
        ]

        class FakeHistory:
            candle_cache = {}
            previous_close_cache = {}

            async def candles(self, yahoo_symbol):
                return candles

        class FakeHub:
            def __init__(self):
                self.latest = {}
                self.poll_source = None
                self.poll_delayed = False
                self.poll_detail = ""
                self.note = ""

            def ingest(self, tick):
                self.latest[tick["s"]] = tick

            def fyers_healthy(self):
                return False

        fake_history = FakeHistory()
        fake_hub = FakeHub()
        index_cache = {}
        with (
            patch.object(live_main, "history", fake_history),
            patch.object(live_main, "hub", fake_hub),
            patch.object(live_main, "INDEX_HISTORY_CACHE", index_cache),
            patch.object(live_main, "is_market_open", return_value=False),
        ):
            complete = asyncio.run(live_main.refresh_index_history())

        self.assertTrue(complete)
        self.assertEqual(set(fake_hub.latest), set(YAHOO_INDEX_SYMBOLS))
        self.assertEqual({tick["ltp"] for tick in fake_hub.latest.values()}, {105.0})
        self.assertEqual(set(index_cache), set(YAHOO_INDEX_SYMBOLS.values()))
        self.assertEqual(fake_history.candle_cache, {})

    def test_missing_index_history_is_reported_for_retry(self):
        candles = [
            (1796893200.0, 100.0, 103.0, 99.0),
            (1796979600.0, 105.0, 107.0, 102.0),
        ]

        class FakeHistory:
            candle_cache = {}
            previous_close_cache = {}

            async def candles(self, yahoo_symbol):
                return [] if yahoo_symbol == YAHOO_INDEX_SYMBOLS["INDIAVIX"] else candles

        class FakeHub:
            def __init__(self):
                self.latest = {}
                self.poll_source = None
                self.poll_delayed = False
                self.poll_detail = ""
                self.note = ""

            def ingest(self, tick):
                self.latest[tick["s"]] = tick

            def fyers_healthy(self):
                return False

        fake_history = FakeHistory()
        fake_hub = FakeHub()
        index_cache = {}
        with (
            patch.object(live_main, "history", fake_history),
            patch.object(live_main, "hub", fake_hub),
            patch.object(live_main, "INDEX_HISTORY_CACHE", index_cache),
            patch.object(live_main, "is_market_open", return_value=False),
        ):
            complete = asyncio.run(live_main.refresh_index_history())

        self.assertFalse(complete)
        self.assertNotIn("INDIAVIX", fake_hub.latest)
        self.assertEqual(len(fake_hub.latest), len(YAHOO_INDEX_SYMBOLS) - 1)


if __name__ == "__main__":
    unittest.main()
