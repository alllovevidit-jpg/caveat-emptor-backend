"""
Caveat Emptor backtest: does the rule-based signal actually carry information?

It replays the SAME scoring rules the website uses (trend vs 20/50-day averages, RSI, 30-day momentum,
day move, 52-week position) on every past trading day of every stock, using only data available on that
day, then looks at what the stock did afterwards.

What it reports, honestly
  * raw average forward return and hit rate per verdict
  * excess return versus the average stock on the same day (strips out market-wide moves)
  * a standard error that clusters by date, because stocks move together; "significant" means the
    excess return is more than 2 standard errors from zero
  * a simulated trade for buy signals: 5% stop, 8% target, 20-day time exit, round-trip costs deducted

Limits you should keep in mind: about one year of data, only stocks that still exist (survivorship bias),
no slippage model beyond a flat cost, and a past result is not a promise.

Pure functions, no network. Candle = (epoch_seconds, close, high, low).
"""

from __future__ import annotations

import statistics
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Sequence, Tuple

try:
    from .analytics import Candle, _ist_day, rsi_wilder, sma
except ImportError:  # pragma: no cover
    from analytics import Candle, _ist_day, rsi_wilder, sma  # type: ignore

HORIZONS = (5, 10, 20)
MIN_BARS = 51  # the 50-day average needs 50 closes
TARGET_PCT = 0.08
STOP_PCT = 0.05
TRADE_DAYS = 20


def indian_cost_breakdown(
    brokerage_pct: float = 0.03,
    stt_pct: float = 0.20,
    exchange_pct: float = 0.00594,
    sebi_pct: float = 0.0002,
    gst_rate: float = 0.18,
    stamp_duty_pct: float = 0.015,
    dp_pct: float = 0.01593,
    slippage_pct: float = 0.05,
) -> Dict[str, float]:
    """Configurable round-trip Indian equity delivery transaction cost breakdown (in %).

    Includes typical sell-side DP charge (₹15.93 on a ₹1,00,000 position ≈ 0.01593% incl. GST).
    """
    gst_pct = (brokerage_pct + exchange_pct + sebi_pct) * gst_rate
    total = brokerage_pct + stt_pct + exchange_pct + sebi_pct + gst_pct + stamp_duty_pct + dp_pct + slippage_pct
    return {
        "brokerage_pct": round(brokerage_pct, 4),
        "stt_pct": round(stt_pct, 4),
        "exchange_pct": round(exchange_pct, 5),
        "sebi_pct": round(sebi_pct, 5),
        "gst_pct": round(gst_pct, 4),
        "stamp_duty_pct": round(stamp_duty_pct, 4),
        "dp_pct": round(dp_pct, 5),
        "slippage_pct": round(slippage_pct, 4),
        "total_pct": round(total, 4),
    }


DEFAULT_COST_BREAKDOWN = indian_cost_breakdown()
DEFAULT_COST_PCT = DEFAULT_COST_BREAKDOWN["total_pct"]  # ~0.324% round-trip Indian delivery costs + DP + slippage
MAX_CLEAN_DAY_MOVE_PCT = 35.0  # Guard against unadjusted stock splits / bad prints

BUY = ("STRONG BUY", "ACCUMULATE")
VERDICTS = ("STRONG BUY", "ACCUMULATE", "HOLD", "SELL / BOOK PROFIT")


def _clamp(x: float, lo: float, hi: float) -> float:
    return min(hi, max(lo, x))


def score_at(
    closes: Sequence[float],
    i: int,
    *,
    highs: Optional[Sequence[float]] = None,
    lows: Optional[Sequence[float]] = None,
) -> Optional[Tuple[int, str]]:
    """Score and verdict using only bars[0..i]. Mirrors computeSignal() in the website.

    CE-011: When highs/lows are provided, uses traded 52-week high/low extremes
    matching build_analytics() and frontend computeSignal().
    """
    if i < MIN_BARS - 1 or i >= len(closes):
        return None
    window = closes[: i + 1]
    price = window[-1]
    prev = window[-2]
    if price <= 0 or prev <= 0:
        return None
    sma20 = sma(window, 20)
    sma50 = sma(window, 50)
    rsi = rsi_wilder(window)
    ret30 = (price / window[-22] - 1.0) * 100.0 if len(window) > 21 and window[-22] > 0 else None
    chg = (price / prev - 1.0) * 100.0
    last252 = window[-252:]
    if highs is not None and lows is not None and len(highs) > i and len(lows) > i:
        h_win = [h for h in highs[: i + 1][-252:] if h is not None and h > 0]
        l_win = [lo_v for lo_v in lows[: i + 1][-252:] if lo_v is not None and lo_v > 0]
        hi = max(h_win) if h_win else max(last252)
        lo = min(l_win) if l_win else min(last252)
    else:
        hi, lo = max(last252), min(last252)
    pos52 = (price - lo) / (hi - lo) if hi > lo else None

    s = 50.0
    if sma50 is not None:
        s += 12 if price > sma50 else -12
    if sma20 is not None:
        s += 6 if price > sma20 else -6
    if rsi is not None:
        if rsi >= 75:
            s -= 8
        elif rsi >= 60:
            s += 8
        elif rsi >= 45:
            s += 4
        elif rsi >= 30:
            s -= 4
        else:
            s -= 6
    if ret30 is not None:
        s += _clamp(ret30, -20, 20) * 0.7
    s += _clamp(chg, -4, 4) * 1.5
    if pos52 is not None:
        if pos52 >= 0.85:
            s += 5
        elif pos52 <= 0.15:
            s -= 6
    score = int(round(_clamp(s, 1, 99)))

    book_profit = rsi is not None and rsi >= 75 and (ret30 or 0) >= 8
    if book_profit:
        verdict = "SELL / BOOK PROFIT"
    elif score >= 72:
        verdict = "STRONG BUY"
    elif score >= 58:
        verdict = "ACCUMULATE"
    elif score >= 42:
        verdict = "HOLD"
    else:
        verdict = "SELL / BOOK PROFIT"
    return score, verdict


def simulate_trade(
    candles: Sequence[Sequence[float]],
    i: int,
    cost_pct: float = DEFAULT_COST_PCT,
    *,
    require_open: bool = True,
) -> Optional[Tuple[float, str]]:
    """
    No look-ahead bias: signal generated at T (index i) executes at T+1's opening price
    (accounting for overnight gaps from close[T] -> open[T+1]).
    Monitors 5% stop and 8% target from T+1 intraday range onward (stop wins if both hit same day).
    """
    if i + 1 >= len(candles):
        return None
    next_bar = candles[i + 1]
    if len(next_bar) >= 5 and next_bar[4] is not None and float(next_bar[4]) > 0:
        # CE-029: Reject candles explicitly flagged as synthetic/substituted OHLC for execution
        if len(next_bar) >= 6 and isinstance(next_bar[5], bool) and next_bar[5]:
            return None
        entry = float(next_bar[4])
    elif require_open:
        return None
    else:
        entry = float(next_bar[1])
    if entry <= 0:
        return None
    stop = entry * (1 - STOP_PCT)
    target = entry * (1 + TARGET_PCT)
    last = min(len(candles) - 1, i + TRADE_DAYS)
    if last < i + 1:
        return None
    for j in range(i + 1, last + 1):
        bar = candles[j]
        _, _, high, low = bar[:4]
        bar_open = float(bar[4]) if len(bar) >= 5 and bar[4] is not None and float(bar[4]) > 0 else None
        # Realistic overnight gap-through-stop fill at the opening print
        if j > i + 1 and bar_open is not None and bar_open <= stop:
            return ((bar_open / entry - 1.0) * 100.0 - cost_pct, "gap_stop")
        if low <= stop:
            return (-STOP_PCT * 100 - cost_pct, "stop")
        if high >= target:
            target_fill = max(target, bar_open) if (j > i + 1 and bar_open is not None and bar_open >= target) else target
            return ((target_fill / entry - 1.0) * 100.0 - cost_pct, "target")
    if last - i < TRADE_DAYS:
        return None  # not enough future to judge a full trade
    return ((candles[last][1] / entry - 1) * 100 - cost_pct, "time")


def _stats(values: List[float]) -> Dict[str, Any]:
    if not values:
        return {"n": 0, "mean": None, "median": None, "hit": None}
    return {
        "n": len(values),
        "mean": round(statistics.fmean(values), 3),
        "median": round(statistics.median(values), 3),
        "hit": round(100.0 * sum(1 for v in values if v > 0) / len(values), 1),
    }


def run_backtest(
    candle_sets: Dict[str, Sequence[Candle]],
    horizons: Sequence[int] = HORIZONS,
    cost_pct: float = DEFAULT_COST_PCT,
) -> Dict[str, Any]:
    # observations[(h)] -> list of (day, verdict, raw_return)
    obs: Dict[int, List[Tuple[str, str, float]]] = {h: [] for h in horizons}
    # CE-005: carry (entry_day, symbol, ret, kind) for deterministic chronological sorting
    trades: List[Tuple[str, str, float, str]] = []
    extreme_forward_count = 0
    stocks_used = 0

    for symbol in sorted(candle_sets.keys()):
        candles = candle_sets[symbol]
        if len(candles) < MIN_BARS + min(horizons):
            continue
        closes = [c[1] for c in candles]
        highs = [c[2] if len(c) >= 4 and c[2] is not None and c[2] > 0 else c[1] for c in candles]
        lows = [c[3] if len(c) >= 4 and c[3] is not None and c[3] > 0 else c[1] for c in candles]
        days = [_ist_day(c[0]) for c in candles]
        bad = [False] * len(closes)
        for idx in range(1, len(closes)):
            if closes[idx - 1] > 0 and abs((closes[idx] / closes[idx - 1] - 1.0) * 100.0) > MAX_CLEAN_DAY_MOVE_PCT:
                bad[idx] = True
        stocks_used += 1
        for i in range(MIN_BARS - 1, len(candles) - 1):
            # CE-004: eligibility strictly uses information available on or before decision bar i (no future exclusion)
            if any(bad[max(0, i - 5) : i + 1]):
                continue
            res = score_at(closes, i, highs=highs, lows=lows)
            if res is None:
                continue
            _, verdict = res
            for h in horizons:
                if i + h < len(candles) and closes[i] > 0:
                    if any(bad[i + 1 : i + h + 1]):
                        extreme_forward_count += 1
                    obs[h].append((days[i], verdict, (closes[i + h] / closes[i] - 1.0) * 100.0))
            if verdict in BUY:
                t = simulate_trade(candles, i, cost_pct)
                if t is not None:
                    trades.append((days[i + 1], symbol, t[0], t[1]))

    buckets: Dict[str, Dict[str, Any]] = {v: {} for v in VERDICTS}
    buckets["ALL BUY"] = {}
    baseline: Dict[str, Any] = {}

    for h in horizons:
        rows = obs[h]
        baseline[str(h)] = _stats([r for _, _, r in rows])
        by_day: Dict[str, List[float]] = defaultdict(list)
        for d, _, r in rows:
            by_day[d].append(r)
        day_mean = {d: statistics.fmean(v) for d, v in by_day.items()}

        def bucket_stats(selected: List[Tuple[str, str, float]]) -> Dict[str, Any]:
            base = _stats([r for _, _, r in selected])
            if not selected:
                return {**base, "excess": None, "se": None, "days": 0, "significant": False}
            per_day: Dict[str, List[float]] = defaultdict(list)
            for d, _, r in selected:
                per_day[d].append(r - day_mean[d])
            means = [statistics.fmean(v) for v in per_day.values()]
            excess = statistics.fmean(means)
            n_days = len(means)
            if n_days >= 2:
                eff = max(1.0, n_days / h)  # overlapping windows: neighbouring days are not independent
                se = statistics.stdev(means) / (eff ** 0.5)
            else:
                se = None
            significant = bool(se is not None and n_days >= 30 and se > 0 and abs(excess) > 2 * se)
            return {
                **base,
                "excess": round(excess, 3),
                "se": None if se is None else round(se, 3),
                "days": n_days,
                "significant": significant,
            }

        for v in VERDICTS:
            buckets[v][str(h)] = bucket_stats([o for o in rows if o[1] == v])
        buckets["ALL BUY"][str(h)] = bucket_stats([o for o in rows if o[1] in BUY])

    trade_summary: Dict[str, Any]
    if trades:
        # CE-005: sort chronologically by (entry_day, symbol) and aggregate equal-weight daily cohorts
        # instead of sequential per-symbol compounding (prevents 3 concurrent +10% trades reading +33.1%).
        trades.sort(key=lambda t: (t[0], t[1]))
        rets = [r for _, _, r, _ in trades]
        wins = [r for r in rets if r > 0]
        losses = [abs(r) for r in rets if r < 0]
        avg_win = statistics.fmean(wins) if wins else 0.0
        avg_loss = statistics.fmean(losses) if losses else 0.0

        by_entry_day: Dict[str, List[float]] = defaultdict(list)
        for entry_day, _, ret, _ in trades:
            by_entry_day[entry_day].append(ret)
        cohort_days = sorted(by_entry_day.keys())
        cohort_means = [statistics.fmean(by_entry_day[d]) for d in cohort_days]

        # Compound non-overlapping / cohort-averaged daily returns (order-invariant)
        equity = 1.0
        peak = 1.0
        max_dd = 0.0
        for cohort_ret in cohort_means:
            equity *= max(0.01, 1.0 + cohort_ret / 100.0)
            if equity > peak:
                peak = equity
            dd = (peak - equity) / peak * 100.0
            if dd > max_dd:
                max_dd = dd

        # CE-005: Non-overlapping TRADE_DAYS-spaced windows so capital is never reused before exit
        non_overlap_equity = 1.0
        non_overlap_windows = 0
        next_free_idx = 0
        for idx, d in enumerate(cohort_days):
            if idx < next_free_idx:
                continue
            r_mean = statistics.fmean(by_entry_day[d])
            non_overlap_equity *= max(0.01, 1.0 + r_mean / 100.0)
            non_overlap_windows += 1
            next_free_idx = idx + TRADE_DAYS

        trade_summary = {
            "n": len(trades),
            "methodology": "equal_weight_entry_cohort_event_study",
            "range_basis": "traded_high_low",
            "cohort_days": len(cohort_days),
            "non_overlapping_windows": non_overlap_windows,
            "non_overlapping_return_pct": round((non_overlap_equity - 1.0) * 100.0, 2),
            "extreme_forward_events": extreme_forward_count,
            "win_rate": round(100.0 * len(wins) / len(rets), 1),
            "avg_net_return": round(statistics.fmean(rets), 3),
            "total_return_pct": round((equity - 1.0) * 100.0, 2),
            "total_return_note": "Event-study cohort statistic only; overlapping 20-day positions are not capital-constrained. Use non_overlapping_return_pct for sequential capital reference.",
            "max_drawdown_pct": round(max_dd, 2),
            "risk_reward": round(avg_win / avg_loss, 2) if avg_loss > 0 else None,
            "stopped_pct": round(100.0 * sum(1 for _, _, _, k in trades if k in ("stop", "gap_stop")) / len(trades), 1),
            "target_pct": round(100.0 * sum(1 for _, _, _, k in trades if k == "target") / len(trades), 1),
            "timed_out_pct": round(100.0 * sum(1 for _, _, _, k in trades if k == "time") / len(trades), 1),
            "cost_pct": cost_pct,
            "cost_breakdown": DEFAULT_COST_BREAKDOWN,
        }
    else:
        trade_summary = {
            "n": 0,
            "methodology": "equal_weight_entry_cohort_event_study",
            "extreme_forward_events": extreme_forward_count,
            "cost_pct": cost_pct,
            "cost_breakdown": DEFAULT_COST_BREAKDOWN,
        }

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "stocks": stocks_used,
        "observations": len(obs[horizons[0]]) if horizons else 0,
        "horizons": list(horizons),
        "baseline": baseline,
        "buckets": buckets,
        "trades": trade_summary,
        "verdict_text": _verdict_text(buckets, trade_summary, stocks_used),
        "execution_model": "next_session_open",
        "caveats": [
            "Signals generated at candle T close execute at candle T+1 open (accounts for overnight gaps).",
            "About one year of daily data, so a single market regime.",
            "Only stocks that exist today are tested (survivorship bias flatters results).",
            "Costs include brokerage, STT, NSE charges, 18% GST, stamp duty, and slippage; illiquid stocks may incur higher slippage.",
            "Past behaviour does not promise future results. This is not investment advice.",
        ],
    }


def _verdict_text(buckets: Dict[str, Dict[str, Any]], trades: Dict[str, Any], stocks: int) -> str:
    if stocks < 5:
        return "Not enough price history loaded yet to judge the signals."
    b = buckets["ALL BUY"].get("10", {})
    excess = b.get("excess")
    if excess is None:
        return "Not enough data yet to judge the signals."
    tail = ""
    if trades.get("n"):
        tail = (
            f" Simulated buy trades (5% stop, 8% target, costs deducted) averaged {trades['avg_net_return']:+.2f}% "
            f"with a {trades['win_rate']:.0f}% win rate."
        )
    if b.get("significant") and excess > 0:
        return (
            f"In this sample, buy-rated days beat the average stock by {excess:+.2f}% over 10 trading days, "
            f"which is statistically meaningful, but one year of data is a short test.{tail}"
        )
    if b.get("significant") and excess < 0:
        return (
            f"In this sample, buy-rated days did WORSE than the average stock by {excess:+.2f}% over 10 trading days. "
            f"Do not rely on the buy labels.{tail}"
        )
    return (
        f"No statistically meaningful edge found: buy-rated days differed from the average stock by {excess:+.2f}% "
        f"over 10 trading days, within the noise. Treat the labels as a description of recent price action, not a forecast.{tail}"
    )