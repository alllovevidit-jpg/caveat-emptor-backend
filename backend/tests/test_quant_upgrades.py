import unittest

from app.analytics import efficiency_ratio, relative_strength_63
from app.backtest import indian_cost_breakdown, run_backtest, simulate_trade


class QuantUpgradeTests(unittest.TestCase):
    def test_efficiency_ratio_trending_vs_choppy(self):
        trending = [100.0 + i for i in range(15)]
        choppy = [100.0 if i % 2 == 0 else 102.0 for i in range(15)]
        self.assertAlmostEqual(efficiency_ratio(trending, 10), 1.0, places=3)
        self.assertLess(efficiency_ratio(choppy, 10), 0.1)

    def test_relative_strength_63_vs_benchmark(self):
        # 70 aligned IST days: stock rises +2% step faster than benchmark
        stock = [(1700000000 + i * 86400, 100.0 + i * 2.0, 101.0 + i * 2.0, 99.0 + i * 2.0, 100.0 + i * 2.0) for i in range(70)]
        bench = [(1700000000 + i * 86400, 100.0 + i * 0.5, 101.0 + i * 0.5, 99.0 + i * 0.5, 100.0 + i * 0.5) for i in range(70)]
        rs = relative_strength_63(stock, bench)
        self.assertIsNotNone(rs)
        self.assertGreater(rs, 50.0)

    def test_indian_cost_breakdown_includes_dp(self):
        cb = indian_cost_breakdown()
        self.assertIn("dp_pct", cb)
        self.assertGreater(cb["dp_pct"], 0.0)
        self.assertGreater(cb["total_pct"], 0.31)

    def test_simulate_trade_gap_through_stop_fills_at_open(self):
        # Entry at day 1 open = 100. Day 2 gaps down to open = 88 (below 95 stop).
        candles = [
            (1700000000, 100.0, 101.0, 99.0, 100.0),
            (1700086400, 99.0, 100.5, 98.0, 100.0),
            (1700172800, 87.0, 89.0, 86.0, 88.0),
        ]
        res = simulate_trade(candles, 0, cost_pct=0.0)
        self.assertIsNotNone(res)
        ret_pct, reason = res
        self.assertEqual(reason, "gap_stop")
        self.assertAlmostEqual(ret_pct, -12.0, places=2)

    def test_run_backtest_filters_split_jumps(self):
        candles = [
            (1700000000 + i * 86400, 100.0 + i * 0.2, 101.0 + i * 0.2, 99.0 + i * 0.2, 100.0 + i * 0.2)
            for i in range(80)
        ]
        # Inject an unadjusted 50% split drop at bar 60
        for i in range(60, 80):
            t, c, h, lo, o = candles[i]
            candles[i] = (t, c * 0.5, h * 0.5, lo * 0.5, o * 0.5)
        res = run_backtest({"SPLITTEST.NS": candles})
        self.assertEqual(res["stocks"], 1)
        # Ensure the unadjusted -50% split jump did not contaminate the 5-day forward return mean
        mean5 = res["baseline"]["5"]["mean"]
        if mean5 is not None:
            self.assertGreater(mean5, -5.0)


if __name__ == "__main__":
    unittest.main()
