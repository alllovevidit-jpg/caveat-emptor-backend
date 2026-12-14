import io
import sys
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

from fetch_eod import (  # noqa: E402
    compute_indicators,
    parse_bhavcopy_csv,
    parse_bhavcopy_zip,
    parse_index_close_csv,
)


BHAVCOPY_FIXTURE = """TradDt,BizDt,Sgmt,Src,FinInstrmTp,FinInstrmId,ISIN,TckrSymb,SctySrs,XpryDt,FininstrmActlXpryDt,StrkPric,OptnTp,FinInstrmNm,OpnPric,HghPric,LwPric,ClsPric,LastPric,PrvsClsgPric,UndrlygPric,SttlmPric,OpnIntrst,ChngInOpnIntrst,TtlTradgVol,TtlTrfVal,TtlNbOfTxsExctd,SsnId,NewBrdLotQty,Rmks,Rsvd1,Rsvd2,Rsvd3,Rsvd4
2026-12-11,2026-12-11,CM,NSE,STK,2885,INE002A01018,RELIANCE,EQ,,,,,"RELIANCE INDUSTRIES LTD",1274.00,1291.00,1269.00,1284.70,1284.50,1278.80,,,0,0,13572546,17435100000,250000,F1,1,,,,,
2026-12-11,2026-12-11,CM,NSE,STK,2885,INE002A01018,RELIANCE,BL,,,,,"RELIANCE BLOCK",1280.00,1280.00,1280.00,1280.00,1280.00,1280.00,,,0,0,1000,1280000,1,F1,1,,,,,
2026-12-11,2026-12-11,CM,NSE,STK,11536,INE467B01029,TCS,EQ,,,,,"TATA CONSULTANCY SERVICES",2650.00,2670.00,2635.00,2646.60,2646.00,2660.00,,,0,0,2100450,5560000000,98000,F1,1,,,,,
2026-12-11,2026-12-11,CM,NSE,STK,99999,INE999A01000,NOTIN500,EQ,,,,,"OTHER CO",100.00,102.00,99.00,101.00,101.00,100.00,,,0,0,5000,505000,20,F1,1,,,,,
"""

INDEX_FIXTURE = """Index Name,Index Date,Open Index Value,High Index Value,Low Index Value,Closing Index Value,Points Change,Change(%),Volume,Turnover (Rs. Cr.),P/E,P/B,Div Yield
Nifty 50,11-12-2026,25590.35,25953.90,25550.10,25921.80,-42.10,-0.16,245000000,29500.5,22.4,3.6,1.25
Nifty Bank,11-12-2026,64200.00,64610.00,64100.00,64552.90,256.40,0.40,125000000,14200.0,15.8,2.4,0.85
Unmapped Index,11-12-2026,1000,1010,990,1005,5,0.5,1000,10,20,3,1
"""


class EodPipelineTests(unittest.TestCase):
    def test_parse_bhavcopy_filters_to_wanted_eq_series(self):
        parsed = parse_bhavcopy_csv(BHAVCOPY_FIXTURE, {"RELIANCE", "TCS"})
        self.assertEqual(set(parsed.keys()), {"RELIANCE", "TCS"})
        # Ensures BL series did NOT overwrite EQ series
        self.assertEqual(parsed["RELIANCE"], ["2026-12-11", 1274.0, 1291.0, 1269.0, 1284.7, 13572546, 1278.8])
        self.assertEqual(parsed["TCS"], ["2026-12-11", 2650.0, 2670.0, 2635.0, 2646.6, 2100450, 2660.0])

    def test_parse_bhavcopy_zip_roundtrip(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("BhavCopy_NSE_CM_0_0_0_20261211_F_0000.csv", BHAVCOPY_FIXTURE)
        parsed = parse_bhavcopy_zip(buf.getvalue(), {"RELIANCE"})
        self.assertEqual(list(parsed.keys()), ["RELIANCE"])
        self.assertEqual(parsed["RELIANCE"][4], 1284.7)

    def test_parse_index_close_csv(self):
        parsed = parse_index_close_csv(INDEX_FIXTURE, "2026-12-11")
        self.assertEqual(set(parsed.keys()), {"NIFTY50", "BANKNIFTY"})
        self.assertEqual(parsed["NIFTY50"][4], 25921.8)
        self.assertEqual(parsed["NIFTY50"][6], 25963.9)

    def test_compute_indicators_sma_rsi_and_52w_range(self):
        # 60 deterministic sessions: closes 101..160 (monotonically rising +1/day)
        rows = []
        for i in range(60):
            close = 101.0 + i
            rows.append([f"2026-01-{(i % 28) + 1:02d}", close - 0.5, close + 2.0, close - 2.0, close, 100000 + i * 100])
        ind = compute_indicators(rows)
        # 52w high/low: max(high)=162.0, min(low)=99.0
        self.assertEqual(ind["h52"], 162.0)
        self.assertEqual(ind["l52"], 99.0)
        # SMA20 of 141..160 = 150.5; SMA50 of 111..160 = 135.5
        self.assertEqual(ind["sma20"], 150.5)
        self.assertEqual(ind["sma50"], 135.5)
        # Strictly rising series -> RSI(14) = 100.0
        self.assertEqual(ind["rsi14"], 100.0)
        # Constant TR = 4.0 -> ATR(14) = 4.0
        self.assertEqual(ind["atr14"], 4.0)


if __name__ == "__main__":
    unittest.main()
