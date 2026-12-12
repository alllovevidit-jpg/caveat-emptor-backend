import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.providers import parse_yahoo_quotes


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


if __name__ == "__main__":
    unittest.main()
