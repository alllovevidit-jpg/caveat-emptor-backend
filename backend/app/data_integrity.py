"""
Canonical data integrity primitives for Caveat Emptor (Audit CE-008 through CE-014).

Free corporate-action reconciliation strategy (CE-014 / CE-015):
  - Yahoo Finance chart v8 provides split- and dividend-adjusted closes (`adjclose`) for free.
  - NSE's official daily Bhavcopy CSV (`BhavCopy_NSE_CM_0_0_0_YYYYMMDD_F_0000.csv.zip`)
    provides unadjusted raw exchange closes, highs, lows, opens, and volumes.
  - Comparing ratio jumps between raw Bhavcopy and adjusted Yahoo history flags splits/bonuses
    without paid commercial feeds (preserve raw OHLCV separately from adjusted series).
"""

from __future__ import annotations

import logging
import math
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

log = logging.getLogger("marketmind.integrity")

IST = timezone(timedelta(hours=5, minutes=30))

PROVIDER_RANK: Dict[str, int] = {
    "fyers": 5,
    "upstox": 4,
    "nse": 3,
    "yahoo": 2,
    "nse_eod": 1,
    "static_eod": 1,
}


def normalize_session_id(ts: float) -> str:
    """CE-013: Map any UTC or IST epoch timestamp to canonical NSE session date (YYYY-MM-DD, IST)."""
    return datetime.fromtimestamp(float(ts), tz=IST).strftime("%Y-%m-%d")


def _is_finite_pos(val: Any) -> bool:
    try:
        x = float(val)
        return math.isfinite(x) and x > 0
    except (TypeError, ValueError):
        return False


def _is_finite_nonneg(val: Any) -> bool:
    try:
        x = float(val)
        return math.isfinite(x) and x >= 0
    except (TypeError, ValueError):
        return False


def sanitize_quote_fields(raw: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """CE-009: Preserve nullable fields and field-level quality flags; never invent missing values.

    - Returns None if price (`ltp`) is missing, negative, zero, or nonfinite.
    - Keeps observed `0` volume intact as `0` (quality='observed').
    - Keeps missing `prev_close`/`open`/`high`/`low`/`volume` as `None` (quality='missing').
    - Computes `change_pct` ONLY when a valid positive `prev_close` is present.
    """
    ltp_raw = raw.get("ltp")
    if not _is_finite_pos(ltp_raw):
        return None
    ltp = float(ltp_raw)

    quality: Dict[str, str] = {"ltp": "observed"}

    def opt_pos(key: str) -> Optional[float]:
        v = raw.get(key)
        if v is None:
            quality[key] = "missing"
            return None
        if not _is_finite_pos(v):
            quality[key] = "invalid"
            return None
        quality[key] = "observed"
        return float(v)

    prev_close = opt_pos("prev_close")
    open_p = opt_pos("open")
    high_p = opt_pos("high")
    low_p = opt_pos("low")

    # Quarantine malformed OHLC relationships rather than silently fabricating them
    if high_p is not None and low_p is not None and high_p < low_p:
        quality["high"] = "invalid"
        quality["low"] = "invalid"
        high_p = None
        low_p = None

    vol_raw = raw.get("volume")
    volume: Optional[float]
    if vol_raw is None:
        volume = None
        quality["volume"] = "missing"
    elif _is_finite_nonneg(vol_raw):
        volume = float(vol_raw)
        quality["volume"] = "observed"
    else:
        volume = None
        quality["volume"] = "invalid"

    change_pct: Optional[float] = None
    if prev_close is not None and prev_close > 0:
        change_pct = round(((ltp - prev_close) / prev_close) * 100.0, 4)
        quality["change_pct"] = "derived"
    else:
        quality["change_pct"] = "missing"

    return {
        "symbol": str(raw.get("symbol") or "").strip().upper(),
        "ltp": ltp,
        "prev_close": prev_close,
        "open": open_p,
        "high": high_p,
        "low": low_p,
        "volume": volume,
        "change_pct": change_pct,
        "source": str(raw.get("source") or "unknown").strip().lower(),
        "ts": float(raw.get("ts") or 0.0),
        "field_quality": quality,
    }


def merge_daily_candles(
    records: Iterable[Dict[str, Any]],
    *,
    include_provisional: bool = False,
) -> Tuple[List[Dict[str, Any]], int]:
    """CE-012 & CE-013: Deduplicate daily candles strictly on (symbol, session_id).

    Resolves cross-provider conflicts deterministically:
      1. Finalized (`is_complete=True`) beats provisional (`is_complete=False`).
      2. Higher provider rank (`fyers > upstox > nse > yahoo > nse_eod`) wins.
      3. Newer timestamp breaks ties.

    Returns (sorted_bars, conflicts_resolved).
    """
    chosen: Dict[Tuple[str, str], Dict[str, Any]] = {}
    conflicts = 0

    for rec in records:
        if not include_provisional and rec.get("is_complete") is False:
            continue
        sym = str(rec.get("symbol") or "").strip().upper()
        ts = rec.get("ts")
        if not sym or not _is_finite_pos(ts):
            continue
        session_id = normalize_session_id(float(ts))
        key = (sym, session_id)
        item = {
            **rec,
            "symbol": sym,
            "session_id": session_id,
            "source": str(rec.get("source") or "unknown").strip().lower(),
            "is_complete": bool(rec.get("is_complete", True)),
        }
        cur = chosen.get(key)
        if cur is None:
            chosen[key] = item
            continue
        conflicts += 1
        cur_score = (1 if cur["is_complete"] else 0, PROVIDER_RANK.get(cur["source"], 0), float(cur.get("ts") or 0.0))
        new_score = (1 if item["is_complete"] else 0, PROVIDER_RANK.get(item["source"], 0), float(item.get("ts") or 0.0))
        if new_score > cur_score:
            log.debug("Candle conflict %s %s: %s replaced by %s", sym, session_id, cur["source"], item["source"])
            chosen[key] = item

    out = sorted(chosen.values(), key=lambda r: (r["symbol"], r["session_id"]))
    return out, conflicts


def filter_finalized_candles(candles: Sequence[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """CE-012: Strictly exclude provisional intraday candles from finalized series."""
    return [c for c in candles if c.get("is_complete", True) is True]


def traded_52w_range(candles: Sequence[Sequence[float]], window_bars: int = 252) -> Dict[str, Any]:
    """CE-011: Compute traded 52-week high/low from candle HIGH and LOW (never closing prices)."""
    sliced = candles[-window_bars:]
    highs = [float(c[2]) for c in sliced if len(c) >= 4 and _is_finite_pos(c[2])]
    lows = [float(c[3]) for c in sliced if len(c) >= 4 and _is_finite_pos(c[3])]
    closes = [float(c[1]) for c in sliced if len(c) >= 2 and _is_finite_pos(c[1])]
    return {
        "high_52w": max(highs) if highs else None,
        "low_52w": min(lows) if lows else None,
        "high_close_52w": max(closes) if closes else None,
        "low_close_52w": min(closes) if closes else None,
        "bars_used": len(sliced),
        "is_partial": len(sliced) < window_bars,
    }


def compute_breadth_cohorts(
    quotes: Dict[str, Dict[str, Any]],
    eligible_symbols: Sequence[str],
) -> Dict[str, Any]:
    """CE-008 & CE-010: Exact set reconciliation + per-source freshness cohorts.

    Invariant guaranteed:
      advancing + declining + unchanged + unknown == len(set(eligible_symbols))
    """
    eligible = sorted(set(eligible_symbols))
    adv = dec = unch = unk = 0
    cohorts: Dict[str, int] = {"fresh": 0, "delayed": 0, "stale": 0, "unavailable": 0}
    by_source: Dict[str, int] = {}

    for sym in eligible:
        q = quotes.get(sym)
        if not q or not _is_finite_pos(q.get("ltp")):
            unk += 1
            cohorts["unavailable"] += 1
            continue
        src = str(q.get("source") or "unknown").lower()
        by_source[src] = by_source.get(src, 0) + 1
        # CE-010: fail-closed freshness mapping — unknown providers/states default to 'unavailable', never 'fresh'.
        raw_fresh = q.get("freshness")
        if raw_fresh is not None:
            freshness = str(raw_fresh).strip().lower()
            if freshness == "live":
                freshness = "fresh"
            elif freshness == "market_closed":
                freshness = "stale"
        elif src == "yahoo":
            freshness = "delayed"
        elif src in ("nse_eod", "static_eod"):
            freshness = "stale"
        elif src in ("fyers", "upstox", "nse"):
            freshness = "fresh"
        else:
            freshness = "unavailable"
        if freshness in cohorts:
            cohorts[freshness] += 1
        else:
            cohorts["unavailable"] += 1

        chp = q.get("change_pct", q.get("chp"))
        if chp is None or not math.isfinite(float(chp)):
            unk += 1
        else:
            v = float(chp)
            if v > 0.005:
                adv += 1
            elif v < -0.005:
                dec += 1
            else:
                unch += 1

    all_live = cohorts["fresh"] == len(eligible) and len(eligible) > 0
    return {
        "eligible_count": len(eligible),
        "advancing": adv,
        "declining": dec,
        "unchanged": unch,
        "unknown": unk,
        "reconciled": (adv + dec + unch + unk) == len(eligible),
        "cohorts": cohorts,
        "by_source": by_source,
        "all_universe_live": all_live,
    }
