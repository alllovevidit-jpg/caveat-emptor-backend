import json
import pathlib
import unittest

from fastapi.testclient import TestClient

from app import live_main
from app.analytics import est_var95_1d_pct, risk_tier_from_vol
from app.providers import parse_upstox_quotes

FIXTURE = pathlib.Path(__file__).parent / "fixtures" / "upstox_quotes.json"


class ZerodhaInspiredUpgradeTests(unittest.TestCase):
    def test_golden_upstox_fixture_parses_all_symbols(self):
        payload = json.loads(FIXTURE.read_text(encoding="utf-8"))
        mapping = {
            "NSE_EQ|INE002A01018": "RELIANCE.NS",
            "NSE_EQ|INE467B01029": "TCS.NS",
            "NSE_INDEX|Nifty 50": "NIFTY50",
        }
        ticks = parse_upstox_quotes(payload, mapping)
        self.assertEqual(set(ticks.keys()), {"RELIANCE.NS", "TCS.NS", "NIFTY50"})
        self.assertEqual(ticks["TCS.NS"]["ltp"], 4120.0)

    def test_risk_tier_and_var95(self):
        self.assertEqual(risk_tier_from_vol(18.0), "Low")
        self.assertEqual(risk_tier_from_vol(28.0), "Moderate")
        self.assertEqual(risk_tier_from_vol(42.0), "High")
        self.assertEqual(risk_tier_from_vol(55.0), "Extreme")
        self.assertIsNone(risk_tier_from_vol(None))
        var = est_var95_1d_pct(25.0)
        self.assertIsNotNone(var)
        self.assertGreater(var, 2.0)

    def test_mcp_tools_manifest_and_call_plus_http_metrics(self):
        client = TestClient(live_main.app)
        manifest = client.get("/api/v1/mcp/tools")
        self.assertEqual(manifest.status_code, 200)
        body = manifest.json()
        self.assertTrue(body["readOnly"])
        self.assertGreaterEqual(len(body["tools"]), 4)

        call_res = client.post("/api/v1/mcp/call", json={"name": "get_market_breadth", "arguments": {}})
        self.assertEqual(call_res.status_code, 200)
        self.assertIn("adRatio", call_res.json())

        diag = client.get("/diagnostics")
        self.assertEqual(diag.status_code, 200)
        self.assertIn("http_metrics", diag.json())
        self.assertIn("upstox", diag.json().get("providers", {}))


if __name__ == "__main__":
    unittest.main()
