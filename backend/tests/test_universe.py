from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.universe import load_nifty500_snapshot, parse_nifty500_csv, yahoo_symbol_for_constituent


class Nifty500UniverseTests(unittest.TestCase):
    def test_bundled_snapshot_has_500_distinct_supported_symbols(self):
        constituents = load_nifty500_snapshot()

        self.assertEqual(len(constituents), 500)
        self.assertEqual(len({item["ticker"] for item in constituents}), 500)
        self.assertTrue(all(item["symbol"].endswith(".NS") for item in constituents))
        self.assertTrue(all(item["name"] and item["sector"] for item in constituents))

    def test_parser_rejects_duplicate_symbols(self):
        csv_text = (
            "Company Name,Industry,Symbol,Series\n"
            "One Ltd,Finance,ONE,EQ\n"
            "Duplicate Ltd,Finance,ONE,EQ\n"
        )

        with self.assertRaisesRegex(ValueError, "Duplicate NIFTY 500 symbol"):
            parse_nifty500_csv(csv_text, minimum_count=1)

    def test_parser_keeps_listed_non_eq_series_constituents(self):
        csv_text = (
            "Company Name,Industry,Symbol,Series\n"
            "Trust One,Realty,TRUSTONE,RR\n"
            "Company Two,Telecommunication,COMPANYTWO,BE\n"
        )

        constituents = parse_nifty500_csv(csv_text, minimum_count=2)

        self.assertEqual([item["series"] for item in constituents], ["RR", "BE"])

    def test_bagmane_uses_bse_symbol_with_established_history(self):
        constituent = parse_nifty500_csv(
            "Company Name,Industry,Symbol,Series\n"
            "Bagmane Prime Office REIT,Realty,BAGMANE,RR\n",
            minimum_count=1,
        )[0]

        self.assertEqual(yahoo_symbol_for_constituent(constituent), "BAGMANE.BO")

    def test_existing_reit_history_aliases_remain_unchanged(self):
        constituents = parse_nifty500_csv(
            "Company Name,Industry,Symbol,Series\n"
            "Embassy Office Parks REIT,Realty,EMBASSY,RR\n"
            "Brookfield India REIT,Realty,BIRET,RR\n",
            minimum_count=2,
        )

        self.assertEqual(
            [yahoo_symbol_for_constituent(item) for item in constituents],
            ["EMBASSY.NS", "BIRET.NS"],
        )


if __name__ == "__main__":
    unittest.main()
