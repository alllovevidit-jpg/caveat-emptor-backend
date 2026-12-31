"""
Caveat Emptor analytics: real technical indicators from real daily candles (Yahoo Finance chart data).

Everything that computes is a pure function (unit-tested, no network).
HistoryFetcher does the network part: one request per symbol, a few at a time, then cached by the caller.

Short keys sent to the browser (per symbol):
  r    RSI(14), Wilder smoothing            s20 / s50   simple moving averages of the close
  atr  Average True Range(14)               b           beta versus NIFTY 50 (daily returns)
  h    52-week high                         l           52-week low
  r30  % change over the last ~21 sessions  hist        [[epoch_seconds, close], ...] last 90 sessions
  mh   MACD(12,26,9) histogram as % of price   pb   Bollinger %B (20,2)   v  annualised volatility % (60d)
  r6   6-month % change                          ch   Chandelier exit: 22d high - 3 x ATR
"""

from __future__ import annotations

import asyncio
import json
import logging
import math
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Sequence, Tuple

log = logging.getLogger("marketmind.analytics")

IST = timezone(timedelta(hours=5, minutes=30))
BENCHMARK = "^NSEI"
HIST_POINTS = 90
MIN_ANALYTIC_CANDLES = 20

Candle = Tuple[float, float, float, float, float]  # (epoch seconds, close, high, low, open)


# --------------------------------------------------------------------------- #
# Pure functions
# --------------------------------------------------------------------------- #

def is_valid_candle(ts: float, c: float, h: float, lo: float, op: Optional[float] = None) -> bool:
    if not (math.isfinite(ts) and math.isfinite(c) and math.isfinite(h) and math.isfinite(lo)):
        return False
    if ts <= 0 or c <= 0 or h <= 0 or lo <= 0:
        return False
    if op is not None:
        if not math.isfinite(op) or op <= 0:
            return False
        if h < max(c, op) or lo > min(c, op):
            return False
    if h < lo or h < c or lo > c:
        return False
    return True


def parse_chart(payload: Dict[str, Any]) -> List[Candle]:
    """Yahoo v8 chart payload -> ordered validated OHLC candles; invalid rows are dropped."""
    try:
        result = payload["chart"]["result"][0]
        stamps = result.get("timestamp") or []
        quote = result["indicators"]["quote"][0]
    except (KeyError, IndexError, TypeError):
        return []
    opens = quote.get("open") or []
    closes = quote.get("close") or []
    highs = quote.get("high") or []
    lows = quote.get("low") or []
    out: List[Candle] = []
    for i, ts in enumerate(stamps):
        try:
            c = closes[i]
            if c is None or c <= 0:
                continue
            h = highs[i] if i < len(highs) and highs[i] is not None else c
            lo = lows[i] if i < len(lows) and lows[i] is not None else c
            op = opens[i] if i < len(opens) and opens[i] is not None and opens[i] > 0 else c
            t_f, c_f, h_f, lo_f, op_f = float(ts), float(c), float(h), float(lo), float(op)
            if not is_valid_candle(t_f, c_f, h_f, lo_f, op_f):
                continue
            out.append((t_f, c_f, h_f, lo_f, op_f))
        except (IndexError, TypeError, ValueError):
            break
    out.sort(key=lambda item: item[0])
    return out


def parse_chart_previous_close(payload: Dict[str, Any]) -> Optional[float]:
    try:
        value = float(payload["chart"]["result"][0]["meta"]["chartPreviousClose"])
    except (KeyError, IndexError, TypeError, ValueError):
        return None
    return value if math.isfinite(value) and value > 0 else None


def _f(value: Any) -> float:
    try:
        return float(str(value).replace(",", ""))
    except (TypeError, ValueError):
        return 0.0


def parse_nse_history(payload: Any) -> List[Candle]:
    """NSE /api/historical/cm/equity rows -> ascending candles. Tolerates both date styles."""
    rows = payload.get("data") if isinstance(payload, dict) else None
    seen: Dict[str, Candle] = {}
    for r in rows or []:
        raw = str(r.get("CH_TIMESTAMP") or r.get("mTIMESTAMP") or "")
        day = None
        for fmt in ("%Y-%m-%d", "%d-%b-%Y"):
            try:
                day = datetime.strptime(raw, fmt)
                break
            except ValueError:
                continue
        close = _f(r.get("CH_CLOSING_PRICE") or r.get("CLOSE"))
        if day is None or close <= 0:
            continue
        high = _f(r.get("CH_TRADE_HIGH_PRICE") or r.get("HIGH")) or close
        low = _f(r.get("CH_TRADE_LOW_PRICE") or r.get("LOW")) or close
        op = _f(r.get("CH_OPENING_PRICE") or r.get("OPEN")) or close
        ts = day.replace(hour=15, minute=30, tzinfo=IST).timestamp()
        if not is_valid_candle(ts, close, high, low, op):
            continue
        seen[day.strftime("%Y-%m-%d")] = (ts, close, high, low, op)
    return [seen[k] for k in sorted(seen)]


def strip_incomplete_session_candle(
    candles: Sequence[Candle],
    market_open: bool,
    now_ts: Optional[float] = None,
) -> Tuple[List[Candle], bool]:
    """Tag and exclude today's forming candle during open market hours when enough closed history exists."""
    seq = list(candles)
    if not market_open or len(seq) <= MIN_ANALYTIC_CANDLES:
        return seq, False
    today_ist = datetime.fromtimestamp(now_ts or time.time(), IST).strftime("%Y-%m-%d")
    if _ist_day(seq[-1][0]) == today_ist:
        return seq[:-1], True
    return seq, False


def detect_trading_gaps(
    candles: Sequence[Candle],
    holidays: Optional[Dict[str, str]] = None,
) -> List[str]:
    """Identify missing NSE weekday trading dates between consecutive candles without fabricating data."""
    if len(candles) < 2:
        return []
    hols = holidays or {}
    present = {_ist_day(c[0]) for c in candles}
    start = datetime.fromtimestamp(candles[0][0], IST).date()
    end = datetime.fromtimestamp(candles[-1][0], IST).date()
    gaps: List[str] = []
    cur = start + timedelta(days=1)
    while cur < end:
        iso = cur.isoformat()
        if cur.weekday() < 5 and iso not in hols and iso not in present:
            gaps.append(iso)
        cur += timedelta(days=1)
    return gaps


def sma(values: Sequence[float], n: int) -> Optional[float]:
    if len(values) < n:
        return None
    return sum(values[-n:]) / n


def rsi_wilder(closes: Sequence[float], n: int = 14) -> Optional[float]:
    """RSI with Wilder's smoothing. Needs n+1 closes."""
    if len(closes) < n + 1:
        return None
    gains = 0.0
    losses = 0.0
    for i in range(1, n + 1):
        d = closes[i] - closes[i - 1]
        if d >= 0:
            gains += d
        else:
            losses -= d
    avg_gain = gains / n
    avg_loss = losses / n
    for i in range(n + 1, len(closes)):
        d = closes[i] - closes[i - 1]
        avg_gain = (avg_gain * (n - 1) + max(d, 0.0)) / n
        avg_loss = (avg_loss * (n - 1) + max(-d, 0.0)) / n
    if avg_loss == 0:
        return 100.0 if avg_gain > 0 else 50.0
    rs = avg_gain / avg_loss
    return 100.0 - 100.0 / (1.0 + rs)


def atr_wilder(candles: Sequence[Candle], n: int = 14) -> Optional[float]:
    if len(candles) < n + 1:
        return None
    trs: List[float] = []
    for i in range(1, len(candles)):
        _, c, h, lo = candles[i][:4]
        prev_close = candles[i - 1][1]
        trs.append(max(h - lo, abs(h - prev_close), abs(lo - prev_close)))
    atr = sum(trs[:n]) / n
    for tr in trs[n:]:
        atr = (atr * (n - 1) + tr) / n
    return atr


def ema(values: Sequence[float], n: int) -> List[float]:
    """Exponential moving average series (seeded with the first n-value SMA), same length as values from index n-1."""
    if len(values) < n or n < 1:
        return []
    k = 2.0 / (n + 1)
    out = [sum(values[:n]) / n]
    for v in values[n:]:
        out.append(v * k + out[-1] * (1 - k))
    return out


def macd_hist(closes: Sequence[float], fast: int = 12, slow: int = 26, signal: int = 9) -> Optional[float]:
    """MACD(12,26,9) histogram = MACD line - signal line, in price units. Positive = bullish momentum building."""
    if len(closes) < slow + signal:
        return None
    ef, es = ema(closes, fast), ema(closes, slow)
    ef = ef[slow - fast:]  # align both series to the same end date
    line = [a - b for a, b in zip(ef, es)]
    sig = ema(line, signal)
    return None if not sig else line[-1] - sig[-1]


def bollinger_pctb(closes: Sequence[float], n: int = 20, k: float = 2.0) -> Optional[float]:
    """%B: where price sits inside the Bollinger Bands. 0 = lower band, 1 = upper band, <0 or >1 = outside."""
    if len(closes) < n:
        return None
    w = closes[-n:]
    mid = sum(w) / n
    sd = (sum((x - mid) ** 2 for x in w) / n) ** 0.5
    if sd == 0:
        return None
    return (closes[-1] - (mid - k * sd)) / (2 * k * sd)


def annual_vol(closes: Sequence[float], window: int = 60) -> Optional[float]:
    """Annualised volatility in percent: stdev of daily log returns over the window x sqrt(252)."""
    import math

    if len(closes) < window + 1:
        return None
    rets = [math.log(closes[i] / closes[i - 1]) for i in range(len(closes) - window, len(closes)) if closes[i - 1] > 0 and closes[i] > 0]
    if len(rets) < 10:
        return None
    m = sum(rets) / len(rets)
    var = sum((r - m) ** 2 for r in rets) / (len(rets) - 1)
    return (var ** 0.5) * (252 ** 0.5) * 100.0


def chandelier_stop(candles: Sequence[Candle], n: int = 22, mult: float = 3.0) -> Optional[float]:
    """Chandelier Exit (long): highest high of the last n sessions minus mult x ATR(14). A volatility-aware trailing stop."""
    if len(candles) < max(n, 15):
        return None
    atr = atr_wilder(candles)
    if atr is None:
        return None
    return max(c[2] for c in candles[-n:]) - mult * atr


def _ist_day(ts: float) -> str:
    return datetime.fromtimestamp(ts, IST).strftime("%Y-%m-%d")


def beta_vs(candles: Sequence[Candle], bench: Sequence[Candle], window: int = 120) -> Optional[float]:
    """Beta of daily returns versus the benchmark, aligned by IST trading day."""
    b_by_day = {_ist_day(c[0]): c[1] for c in bench}
    pairs: List[Tuple[float, float]] = []
    for c_row in candles:
        t, c = c_row[0], c_row[1]
        day = _ist_day(t)
        if day in b_by_day:
            pairs.append((c, b_by_day[day]))
    pairs = pairs[-(window + 1):]
    if len(pairs) < 21:
        return None
    rs = [pairs[i][0] / pairs[i - 1][0] - 1.0 for i in range(1, len(pairs))]
    rb = [pairs[i][1] / pairs[i - 1][1] - 1.0 for i in range(1, len(pairs))]
    mean_s = sum(rs) / len(rs)
    mean_b = sum(rb) / len(rb)
    var_b = sum((x - mean_b) ** 2 for x in rb)
    if var_b == 0:
        return None
    cov = sum((x - mean_s) * (y - mean_b) for x, y in zip(rs, rb))
    return cov / var_b


def efficiency_ratio(closes: Sequence[float], n: int = 10) -> Optional[float]:
    """Kaufman Efficiency Ratio (0 = choppy/sideways, 1 = clean directional trend)."""
    if len(closes) < n + 1:
        return None
    net = abs(closes[-1] - closes[-(n + 1)])
    path = sum(abs(closes[i] - closes[i - 1]) for i in range(len(closes) - n, len(closes)))
    if path == 0:
        return 0.0
    return net / path


def relative_strength_63(candles: Sequence[Candle], bench: Sequence[Candle]) -> Optional[float]:
    """63-session relative strength vs benchmark (stock ROC63 - benchmark ROC63, in %)."""
    if len(candles) < 64 or len(bench) < 64:
        return None
    b_by_day = {_ist_day(c[0]): c[1] for c in bench}
    aligned = [
        (c[1], b_by_day[_ist_day(c[0])])
        for c in candles
        if _ist_day(c[0]) in b_by_day
    ]
    if len(aligned) < 64:
        return None
    s_now, b_now = aligned[-1]
    s_prev, b_prev = aligned[-64]
    if s_prev <= 0 or b_prev <= 0:
        return None
    return (s_now / s_prev - 1.0) * 100.0 - (b_now / b_prev - 1.0) * 100.0


def risk_tier_from_vol(ann_vol: Optional[float]) -> Optional[str]:
    """RMS-inspired volatility risk band from annualized volatility (%)."""
    if ann_vol is None:
        return None
    if ann_vol < 22.0:
        return "Low"
    if ann_vol < 35.0:
        return "Moderate"
    if ann_vol < 50.0:
        return "High"
    return "Extreme"


def est_var95_1d_pct(ann_vol: Optional[float]) -> Optional[float]:
    """Parametric 1-day 95% Value-at-Risk estimate (% of position) from annualized volatility."""
    if ann_vol is None or ann_vol <= 0:
        return None
    return (ann_vol / (252.0 ** 0.5)) * 1.6449


def build_analytics(candles: Sequence[Candle], bench: Sequence[Candle]) -> Optional[Dict[str, Any]]:
    if len(candles) < MIN_ANALYTIC_CANDLES:
        return None
    closes = [c[1] for c in candles]
    last = closes[-1]
    window_candles = candles[-252:]
    # CE-011: traded 52-week high/low uses candle HIGH and LOW extremes (never closing prices)
    highs = [c[2] for c in window_candles if len(c) >= 4 and c[2] > 0]
    lows = [c[3] for c in window_candles if len(c) >= 4 and c[3] > 0]
    close_window = closes[-252:]
    r30 = None
    if len(closes) > 21 and closes[-22] > 0:
        r30 = (last / closes[-22] - 1.0) * 100.0
    ann_v = annual_vol(closes)

    def rnd(x: Optional[float], d: int = 2) -> Optional[float]:
        return None if x is None else round(x, d)

    return {
        "r": rnd(rsi_wilder(closes)),
        "s20": rnd(sma(closes, 20)),
        "s50": rnd(sma(closes, 50)),
        "atr": rnd(atr_wilder(candles)),
        "b": rnd(beta_vs(candles, bench), 3),
        "h": rnd(max(highs) if highs else max(close_window)),
        "l": rnd(min(lows) if lows else min(close_window)),
        "hc": rnd(max(close_window)),
        "lc": rnd(min(close_window)),
        "p52": len(window_candles) < 252,
        "r30": rnd(r30),
        "mh": rnd(None if (m := macd_hist(closes)) is None else m / last * 100.0, 3),
        "pb": rnd(bollinger_pctb(closes), 3),
        "v": rnd(ann_v, 1),
        "rt": risk_tier_from_vol(ann_v),
        "v95": rnd(est_var95_1d_pct(ann_v), 2),
        "r6": rnd((last / closes[-127] - 1.0) * 100.0 if len(closes) > 126 and closes[-127] > 0 else None),
        "rs63": rnd(relative_strength_63(candles, bench)),
        "er10": rnd(efficiency_ratio(closes, 10), 3),
        "ch": rnd(chandelier_stop(candles)),
        "hist": [[int(c[0]), round(c[1], 2)] for c in candles[-HIST_POINTS:]],
    }


# --------------------------------------------------------------------------- #
# Network
# --------------------------------------------------------------------------- #

class HistoryFetcher:
    CHART_HOSTS = ("query1.finance.yahoo.com", "query2.finance.yahoo.com")
    CHART_URL = "https://{host}/v8/finance/chart/{symbol}"

    def __init__(self, user_agent: str, nse_get: Any = None, store: Any = None) -> None:
        self._ua = user_agent
        self._nse_get = nse_get  # async (path, params) -> dict, supplied by NseProvider
        self._store = store
        self._client: Any = None
        self._chart_host_idx = 0
        self._bench: List[Candle] = []
        self._bench_at = 0.0
        self._yahoo_fail_streak = 0
        self._yahoo_blocked_until = 0.0
        self.last_error = ""
        self.candle_cache: Dict[str, List[Candle]] = {}  # kept for the backtest
        self.previous_close_cache: Dict[str, float] = {}
        self.latest_candle_counts: Dict[str, int] = {}
        self.insufficient_history: Dict[str, int] = {}

    async def _ensure(self) -> Any:
        if self._client is None:
            import httpx

            self._client = httpx.AsyncClient(timeout=15.0, follow_redirects=True, headers={"User-Agent": self._ua})
        return self._client

    async def _yahoo_candles(self, yahoo_symbol: str, period1: Optional[int] = None) -> List[Candle]:
        client = await self._ensure()
        last_status: Optional[int] = None
        last_exc: Optional[Exception] = None
        params: Dict[str, Any] = (
            {"period1": int(period1), "period2": int(time.time()) + 86400, "interval": "1d"}
            if period1 is not None and period1 > 0
            else {"range": "1y", "interval": "1d"}
        )
        for attempt in range(len(self.CHART_HOSTS)):
            host = self.CHART_HOSTS[(self._chart_host_idx + attempt) % len(self.CHART_HOSTS)]
            try:
                resp = await client.get(
                    self.CHART_URL.format(host=host, symbol=yahoo_symbol),
                    params=params,
                )
            except Exception as exc:  # noqa: BLE001
                last_exc = exc
                self._chart_host_idx = (self._chart_host_idx + 1) % len(self.CHART_HOSTS)
                continue
            if resp.status_code == 200:
                payload = resp.json()
                previous_close = parse_chart_previous_close(payload)
                if previous_close is None:
                    self.previous_close_cache.pop(yahoo_symbol, None)
                else:
                    self.previous_close_cache[yahoo_symbol] = previous_close
                return parse_chart(payload)
            last_status = resp.status_code
            self._chart_host_idx = (self._chart_host_idx + 1) % len(self.CHART_HOSTS)
            if resp.status_code not in (429, 500, 502, 503, 504):
                break
        if last_status is not None:
            raise RuntimeError(f"Yahoo history HTTP {last_status}")
        raise RuntimeError(f"Yahoo history error: {last_exc}")

    async def _nse_candles(self, symbol: str, series: str = "EQ", from_ts: Optional[float] = None) -> List[Candle]:
        if self._nse_get is None:
            raise RuntimeError("no NSE history source configured")
        today = datetime.now(IST).date()
        start_day = (
            datetime.fromtimestamp(from_ts, IST).date()
            if from_ts is not None and from_ts > 0
            else today - timedelta(days=365)
        )
        payload = await self._nse_get(
            "/api/historical/cm/equity",
            {
                "symbol": symbol,
                "series": json.dumps([series]),
                "from": start_day.strftime("%d-%m-%Y"),
                "to": today.strftime("%d-%m-%Y"),
            },
        )
        return parse_nse_history(payload)

    def _load_persisted_candles(self, symbol: str, exchange: str = "NSE") -> List[Candle]:
        if self._store is None:
            return []
        try:
            rows = self._store.load_candles(symbol, "1d", limit=400, exchange=exchange)
        except Exception as exc:  # noqa: BLE001
            log.warning("HistoryFetcher store load error for %s: %s", symbol, exc)
            return []
        return [(float(r["ts"]), float(r["close"]), float(r["high"]), float(r["low"]), float(r["open"])) for r in rows]

    def _persist_candles(
        self,
        symbol: str,
        fetched: Sequence[Candle],
        *,
        exchange: str = "NSE",
        since_ts: float = 0.0,
    ) -> None:
        if self._store is None or not fetched:
            return
        today_ist = datetime.now(IST).strftime("%Y-%m-%d")
        now_ist = datetime.now(IST)
        market_open_now = now_ist.weekday() < 5 and (9, 15) <= (now_ist.hour, now_ist.minute) < (15, 30)
        to_write: List[Tuple[float, float, float, float, float, float, bool]] = []
        for c in fetched:
            ts, close, high, low = c[:4]
            if since_ts > 0 and ts < since_ts:
                continue
            op = float(c[4]) if len(c) >= 5 and float(c[4]) > 0 else close
            complete = not (market_open_now and _ist_day(ts) == today_ist)
            to_write.append((ts, op, high, low, close, 0.0, complete))
        if to_write:
            try:
                self._store.upsert_candles(symbol, "1d", to_write, exchange=exchange)
            except Exception as exc:  # noqa: BLE001
                log.warning("HistoryFetcher store save error for %s: %s", symbol, exc)

    async def candles(
        self, yahoo_symbol: str, nse_symbol: Optional[str] = None, nse_series: str = "EQ"
    ) -> List[Candle]:
        """Check persistent StateStore first; fetch from Yahoo/NSE only when missing or outdated."""
        exchange = "BSE" if yahoo_symbol.endswith(".BO") else "NSE"
        cached = self._load_persisted_candles(yahoo_symbol, exchange=exchange)
        latest_cached_ts = cached[-1][0] if cached else 0.0
        # Consider persisted daily candles current if >= 20 candles and latest is < 20h old (or same IST day)
        if len(cached) >= MIN_ANALYTIC_CANDLES and latest_cached_ts > 0:
            age_s = time.time() - latest_cached_ts
            if age_s < 20 * 3600 or _ist_day(latest_cached_ts) == datetime.now(IST).strftime("%Y-%m-%d"):
                return cached

        fetched: List[Candle] = []
        fetch_from = int(latest_cached_ts) if len(cached) >= MIN_ANALYTIC_CANDLES and latest_cached_ts > 0 else None
        if time.time() >= self._yahoo_blocked_until:
            try:
                fetched = await self._yahoo_candles(yahoo_symbol, period1=fetch_from)
                self._yahoo_fail_streak = 0
            except Exception as exc:  # noqa: BLE001
                self.last_error = str(exc)[:120]
                self._yahoo_fail_streak += 1
                if self._yahoo_fail_streak >= 5:  # stop hammering a source that is refusing us
                    self._yahoo_blocked_until = time.time() + 600
                    self._yahoo_fail_streak = 0
        if not fetched and nse_symbol and self._nse_get is not None:
            try:
                fetched = await self._nse_candles(nse_symbol, nse_series, from_ts=fetch_from)
            except Exception as exc:  # noqa: BLE001
                self.last_error = f"{self.last_error}; NSE history: {str(exc)[:80]}".strip("; ")

        if fetched:
            # Persist only missing / newer range when updating existing cache
            since = latest_cached_ts if cached else 0.0
            self._persist_candles(yahoo_symbol, fetched, exchange=exchange, since_ts=since)
            # CE-012 / CE-013: canonical (symbol, IST session_id) merge + exclude provisional intraday bar
            try:
                from .data_integrity import merge_daily_candles
            except ImportError:
                from data_integrity import merge_daily_candles  # type: ignore
            now_ist = datetime.now(IST)
            today_ist = now_ist.strftime("%Y-%m-%d")
            market_open_now = now_ist.weekday() < 5 and (9, 15) <= (now_ist.hour, now_ist.minute) < (15, 30)

            def _to_record(c: Candle, src: str) -> Dict[str, Any]:
                ts, close, high, low = c[:4]
                op = float(c[4]) if len(c) >= 5 and c[4] is not None and float(c[4]) > 0 else close
                complete = not (market_open_now and _ist_day(ts) == today_ist)
                return {
                    "symbol": yahoo_symbol,
                    "ts": float(ts),
                    "close": float(close),
                    "high": float(high),
                    "low": float(low),
                    "open": float(op),
                    "source": src,
                    "is_complete": complete,
                }

            records = [_to_record(c, "nse_eod") for c in cached] + [_to_record(c, "yahoo") for c in fetched]
            deduped, _conflicts = merge_daily_candles(records, include_provisional=False)
            if deduped:
                return [(r["ts"], r["close"], r["high"], r["low"], r["open"]) for r in deduped]
            return cached
        return cached

    async def benchmark(self) -> List[Candle]:
        """NIFTY 50 candles for beta. Optional: if unavailable, beta is simply missing."""
        if not self._bench or time.time() - self._bench_at > 6 * 3600:
            try:
                self._bench = await self._yahoo_candles(BENCHMARK)
                self._bench_at = time.time()
            except Exception as exc:  # noqa: BLE001
                log.info("benchmark unavailable, beta will be blank: %s", str(exc)[:80])
                self._bench = []
        return self._bench

    async def analytics_for(
        self, yahoo_symbol: str, nse_symbol: Optional[str] = None, nse_series: str = "EQ"
    ) -> Optional[Dict[str, Any]]:
        bench = await self.benchmark()
        candles = await self.candles(yahoo_symbol, nse_symbol, nse_series)
        self.latest_candle_counts[yahoo_symbol] = len(candles)
        if candles:
            self.candle_cache[yahoo_symbol] = candles
        return build_analytics(candles, bench)

    async def fetch_many(
        self,
        key_to_yahoo: Dict[str, str],
        concurrency: int = 4,
        gap: float = 0.25,
        series_by_key: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Dict[str, Any]]:
        out: Dict[str, Dict[str, Any]] = {}
        sem = asyncio.Semaphore(concurrency)

        async def one(key: str, ysym: str) -> None:
            async with sem:
                try:
                    nse_sym = key[:-3] if key.endswith(".NS") else None
                    nse_series = (series_by_key or {}).get(key, "EQ")
                    result = await self.analytics_for(ysym, nse_sym, nse_series)
                    if result is not None:
                        out[key] = result
                        self.insufficient_history.pop(key, None)
                    elif 0 < self.latest_candle_counts.get(ysym, 0) < MIN_ANALYTIC_CANDLES:
                        self.insufficient_history[key] = self.latest_candle_counts[ysym]
                        self.last_error = (
                            f"{ysym}: {self.latest_candle_counts[ysym]}/{MIN_ANALYTIC_CANDLES} "
                            "daily candles; technical indicators need at least 20"
                        )
                    else:
                        self.insufficient_history.pop(key, None)
                        self.last_error = f"{ysym}: no history returned by Yahoo or NSE"
                except Exception as exc:  # noqa: BLE001
                    self.insufficient_history.pop(key, None)
                    self.last_error = f"{ysym}: {str(exc)[:100]}"
                await asyncio.sleep(gap)

        await asyncio.gather(*(one(k, y) for k, y in key_to_yahoo.items()))
        log.info("history: %d/%d symbols analysed%s", len(out), len(key_to_yahoo),
                 f" (last error: {self.last_error})" if self.last_error and len(out) < len(key_to_yahoo) else "")
        return out

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()