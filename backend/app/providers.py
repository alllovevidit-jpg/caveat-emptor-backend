"""
Caveat Emptor real-data providers (no simulator, no invented prices).

  NseProvider    nseindia.com public JSON (NIFTY 500 constituents + all indices) - 2 requests per cycle,
                 near real time, free, no account. Works best from a home / office connection; NSE blocks
                 many cloud IP ranges.
  YahooProvider  Yahoo Finance batched quote endpoint (<=100 symbols per request, one request per chunk,
                 NOT one request per stock). Delayed, unofficial, may be rate limited. Last-resort fallback.

Fyers (true tick-by-tick WebSocket) lives in main.py because it needs your broker credentials.

Everything that parses data is a pure function so it can be unit-tested without a network.
Only the stdlib is imported at module level; httpx is imported lazily by the provider classes.
"""

from __future__ import annotations

import logging
import math
import os
import random
import time
from datetime import datetime
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

try:
    from .market_calendar import (
        DEFAULT_CALENDAR,
        IST,
        MarketSession,
        get_market_session,
        is_market_open,
        parse_nse_holidays,
        parse_nse_market_status,
    )
except ImportError:  # pragma: no cover
    from market_calendar import (  # type: ignore
        DEFAULT_CALENDAR,
        IST,
        MarketSession,
        get_market_session,
        is_market_open,
        parse_nse_holidays,
        parse_nse_market_status,
    )

log = logging.getLogger("marketmind.providers")

NSE_INDEX_NAMES: Dict[str, str] = {
    "NIFTY 50": "NIFTY50",
    "NIFTY BANK": "BANKNIFTY",
    "NIFTY FINANCIAL SERVICES": "FINNIFTY",
    "NIFTY MIDCAP SELECT": "MIDCPNIFTY",
    "NIFTY IT": "NIFTYIT",
    "INDIA VIX": "INDIAVIX",
}

YAHOO_INDEX_SYMBOLS: Dict[str, str] = {
    "NIFTY50": "^NSEI",
    "BANKNIFTY": "^NSEBANK",
    "SENSEX": "^BSESN",
    "FINNIFTY": "NIFTY_FIN_SERVICE.NS",
    "MIDCPNIFTY": "NIFTY_MID_SELECT.NS",
    "NIFTYIT": "^CNXIT",
    "INDIAVIX": "^INDIAVIX",
}

BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)


class ProviderError(RuntimeError):
    pass


class CircuitBreaker:
    """Three-state circuit breaker (CLOSED -> OPEN -> HALF_OPEN) for market data providers."""

    def __init__(
        self,
        name: str,
        failure_threshold: int = 5,
        cooldown_seconds: float = 45.0,
    ) -> None:
        self.name = name
        self.failure_threshold = max(1, failure_threshold)
        self.cooldown_seconds = max(5.0, cooldown_seconds)
        self.state = "CLOSED"
        self.fail_streak = 0
        self.opened_until = 0.0
        self.last_error = ""
        self.last_success_at = 0.0
        self._half_open_in_flight = False

    def allow_request(self, bypass: bool = False) -> bool:
        if bypass:
            return True
        now = time.time()
        if self.state == "OPEN":
            if now < self.opened_until:
                return False
            self.state = "HALF_OPEN"
            self._half_open_in_flight = False
        if self.state == "HALF_OPEN":
            if self._half_open_in_flight:
                return False
            self._half_open_in_flight = True
        return True

    def cooldown_remaining(self) -> int:
        if self.state != "OPEN":
            return 0
        return max(0, int(self.opened_until - time.time()))

    def record_success(self) -> None:
        self.state = "CLOSED"
        self.fail_streak = 0
        self.opened_until = 0.0
        self.last_error = ""
        self.last_success_at = time.time()
        self._half_open_in_flight = False

    def record_failure(
        self,
        reason: str,
        *,
        hard_trip: bool = False,
        retry_after: Optional[float] = None,
        max_cooldown: float = 300.0,
    ) -> None:
        self.last_error = reason
        self.fail_streak += 1
        self._half_open_in_flight = False
        if self.state == "HALF_OPEN" or hard_trip or self.fail_streak >= self.failure_threshold:
            backoff = min(max_cooldown, self.cooldown_seconds * (2 ** min(max(0, self.fail_streak - 1), 3)))
            if retry_after is not None and retry_after > 0:
                backoff = min(max_cooldown, max(backoff, retry_after))
            self.state = "OPEN"
            self.opened_until = time.time() + backoff

    def reset(self) -> None:
        self.state = "CLOSED"
        self.fail_streak = 0
        self.opened_until = 0.0
        self._half_open_in_flight = False

    def state_dict(self) -> Dict[str, Any]:
        return {
            "state": self.state,
            "fail_streak": self.fail_streak,
            "cooldown_remaining": self.cooldown_remaining(),
            "last_error": self.last_error,
            "last_success_at": self.last_success_at,
        }


def parse_retry_after(headers: Any) -> Optional[float]:
    """Parse HTTP Retry-After seconds if present."""
    if not headers:
        return None
    val = headers.get("retry-after") or headers.get("Retry-After")
    if not val:
        return None
    try:
        secs = float(str(val).strip())
        return secs if math.isfinite(secs) and secs > 0 else None
    except ValueError:
        return None


DEFAULT_FRESHNESS_THRESHOLDS_MS: Dict[str, int] = {
    "fyers": 5_000,
    "nse": 60_000,
    "yahoo": 3_600_000,
}


def compute_freshness_status(
    provider: str,
    age_ms: Optional[int],
    market_open: bool,
    *,
    poll_failing: bool = False,
    timestamp_is_estimated: bool = False,
    exchange_timestamp: Optional[float] = 1.0,
    thresholds_ms: Optional[Dict[str, int]] = None,
) -> str:
    """Backend-computed strict freshness state machine."""
    if not market_open:
        return "MARKET_CLOSED"
    if timestamp_is_estimated or exchange_timestamp is None or exchange_timestamp <= 0 or age_ms is None:
        return "UNKNOWN"
    if poll_failing:
        return "STALE"
    limits = thresholds_ms or DEFAULT_FRESHNESS_THRESHOLDS_MS
    src = (provider or "").lower()
    if src == "fyers":
        return "LIVE" if age_ms <= limits.get("fyers", 5_000) else "STALE"
    if src == "nse":
        return "NEAR_REAL_TIME" if age_ms <= limits.get("nse", 60_000) else "STALE"
    if src == "yahoo":
        return "DELAYED" if age_ms <= limits.get("yahoo", 3_600_000) else "STALE"
    return "UNKNOWN"


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #

def num(value: Any, default: float = 0.0) -> float:
    """Tolerant float parser: handles None, '1,234.50', '-', ''."""
    if value is None:
        return default
    if isinstance(value, (int, float)):
        parsed = float(value)
        return parsed if math.isfinite(parsed) else default
    try:
        text = str(value).replace(",", "").strip()
        if text in ("", "-", "--"):
            return default
        parsed = float(text)
        return parsed if math.isfinite(parsed) else default
    except ValueError:
        return default


def parse_nse_time(text: Any) -> float:
    """'31-Oct-2026 15:30:00' (IST) -> epoch seconds; zero if the source omitted its timestamp."""
    try:
        return datetime.strptime(str(text), "%d-%b-%Y %H:%M:%S").replace(tzinfo=IST).timestamp()
    except (ValueError, TypeError):
        return 0.0


def make_tick(
    key: str, ltp: float, prev: float, change: Optional[float], chp: Optional[float],
    o: float, h: float, l: float, v: float, ts: float,
) -> Optional[Dict[str, Any]]:
    if not math.isfinite(ltp) or ltp <= 0:
        return None
    if math.isfinite(h) and math.isfinite(l) and h > 0 and l > 0 and h < l:
        return None
    if math.isfinite(v) and v < 0:
        return None
    if not math.isfinite(prev) or prev <= 0:
        prev = ltp
    if change is not None and not math.isfinite(change):
        change = None
    if chp is not None and not math.isfinite(chp):
        chp = None
    if change is None:
        change = ltp - prev
    if chp is None:
        chp = (change / prev * 100.0) if prev else 0.0
    received_at = time.time()
    if not math.isfinite(ts) or ts <= 0 or ts > received_at + 300:
        exchange_timestamp: Optional[float] = None
        timestamp_is_estimated = True
        wire_ts = received_at
    else:
        exchange_timestamp = float(ts)
        timestamp_is_estimated = False
        wire_ts = exchange_timestamp
    o = o if math.isfinite(o) and o > 0 else ltp
    h = h if math.isfinite(h) and h > 0 else ltp
    l = l if math.isfinite(l) and l > 0 else ltp
    v = v if math.isfinite(v) and v >= 0 else 0.0
    return {
        "s": key,
        "ltp": ltp,
        "pc": prev,
        "ch": round(change, 4),
        "chp": round(chp, 4),
        "o": o,
        "h": h,
        "l": l,
        "v": v,
        "t": wire_ts,
        "te": timestamp_is_estimated,
        "exchange_timestamp": exchange_timestamp,
        "received_at": received_at,
        "timestamp_is_estimated": timestamp_is_estimated,
    }


def make_daily_close_tick(
    key: str,
    candles: Sequence[Tuple[float, float, float, float]],
    previous_close: Optional[float] = None,
) -> Optional[Dict[str, Any]]:
    if not candles:
        return None
    ts, close, high, low = candles[-1][:4]
    if len(candles) > 1:
        previous_close = candles[-2][1]
    elif previous_close is None:
        previous_close = close
    tick = make_tick(key, close, previous_close, None, None, close, high, low, 0.0, ts)
    if tick is not None:
        tick["src"] = "yahoo"
        tick["dc"] = True  # daily close from historical candles, not an intraday quote
    return tick


# --------------------------------------------------------------------------- #
# Pure parsers (unit-testable)
# --------------------------------------------------------------------------- #

def parse_nse_stocks(payload: Dict[str, Any], wanted: Set[str]) -> Dict[str, Dict[str, Any]]:
    out: Dict[str, Dict[str, Any]] = {}
    for row in payload.get("data", []) or []:
        symbol = row.get("symbol")
        if not symbol:
            continue
        key = f"{symbol}.NS"
        if key not in wanted:
            continue  # skips the index summary row and stocks we do not track
        tick = make_tick(
            key,
            num(row.get("lastPrice")),
            num(row.get("previousClose")),
            num(row.get("change"), default=float("nan")),
            num(row.get("pChange"), default=float("nan")),
            num(row.get("open")),
            num(row.get("dayHigh")),
            num(row.get("dayLow")),
            num(row.get("totalTradedVolume")),
            parse_nse_time(row.get("lastUpdateTime")),
        )
        if tick is not None:
            y_hi, y_lo = num(row.get("yearHigh")), num(row.get("yearLow"))
            if y_hi > 0 and y_lo > 0:
                tick["y52h"], tick["y52l"] = y_hi, y_lo
            if row.get("perChange30d") not in (None, "", "-"):
                tick["c30"] = num(row.get("perChange30d"))
            out[key] = tick
    return out


def parse_nse_quote_equity(payload: Dict[str, Any], key: str) -> Optional[Dict[str, Any]]:
    """NSE /api/quote-equity (single stock) -> (tick + 'name')."""
    pi = payload.get("priceInfo") or {}
    hl = pi.get("intraDayHighLow") or {}
    wk = pi.get("weekHighLow") or {}
    volume = num((payload.get("securityWiseDP") or {}).get("quantityTraded"))
    if volume <= 0:
        volume = num(((payload.get("marketDeptOrderBook") or {}).get("tradeInfo") or {}).get("totalTradedVolume"))
    tick = make_tick(
        key,
        num(pi.get("lastPrice")),
        num(pi.get("previousClose")),
        None if pi.get("change") is None else num(pi.get("change")),
        None if pi.get("pChange") is None else num(pi.get("pChange")),
        num(pi.get("open")),
        num(hl.get("max")),
        num(hl.get("min")),
        volume,
        parse_nse_time((payload.get("metadata") or {}).get("lastUpdateTime")),
    )
    if tick is None:
        return None
    if num(wk.get("max")) > 0 and num(wk.get("min")) > 0:
        tick["y52h"], tick["y52l"] = num(wk.get("max")), num(wk.get("min"))
    tick["name"] = str((payload.get("info") or {}).get("companyName") or key.replace(".NS", ""))
    return tick


def parse_nse_indices(payload: Dict[str, Any], wanted: Set[str]) -> Dict[str, Dict[str, Any]]:
    out: Dict[str, Dict[str, Any]] = {}
    ts = parse_nse_time(payload.get("timestamp"))
    for row in payload.get("data", []) or []:
        key = NSE_INDEX_NAMES.get(str(row.get("index") or row.get("indexSymbol") or "").upper())
        if key is None or key not in wanted:
            continue
        tick = make_tick(
            key,
            num(row.get("last")),
            num(row.get("previousClose")),
            None,
            None,
            num(row.get("open")),
            num(row.get("high")),
            num(row.get("low")),
            0.0,
            ts,
        )
        if tick is not None:
            out[key] = tick
    return out


def parse_yahoo_quotes(payload: Dict[str, Any], symbol_to_key: Dict[str, str]) -> Dict[str, Dict[str, Any]]:
    out: Dict[str, Dict[str, Any]] = {}
    results = ((payload.get("quoteResponse") or {}).get("result")) or []
    for row in results:
        symbol = str(row.get("symbol") or "")
        key = symbol_to_key.get(symbol)
        if key is None:
            continue
        tick = make_tick(
            key,
            num(row.get("regularMarketPrice")),
            num(row.get("regularMarketPreviousClose")),
            num(row.get("regularMarketChange"), default=float("nan")),
            num(row.get("regularMarketChangePercent"), default=float("nan")),
            num(row.get("regularMarketOpen")),
            num(row.get("regularMarketDayHigh")),
            num(row.get("regularMarketDayLow")),
            num(row.get("regularMarketVolume")),
            num(row.get("regularMarketTime")),
        )
        if tick is not None:
            name = row.get("longName") or row.get("shortName")
            if name:
                tick["name"] = str(name)
            exchange = str(row.get("exchange") or "").upper()
            if exchange == "BSE" or symbol.endswith(".BO"):
                tick["ex"] = "BSE"
            elif symbol.endswith(".NS"):
                tick["ex"] = "NSE"
            out[key] = tick
    return out


# --------------------------------------------------------------------------- #
# Network providers
# --------------------------------------------------------------------------- #

class NseProvider:
    name = "nse"
    BASE = "https://www.nseindia.com"
    WARMUP_PATH = "/market-data/live-equity-market"
    BLOCK_BACKOFF_SCHEDULE = (60.0, 120.0, 300.0, 900.0)

    def __init__(self) -> None:
        self._client: Any = None
        self._warmed_at = 0.0
        self.breaker = CircuitBreaker("nse", failure_threshold=3, cooldown_seconds=60.0)
        self.last_error = ""
        self.last_error_code: Optional[Any] = None
        self.last_success_at = 0.0
        self.requests_total = 0
        self.requests_failed = 0
        self.symbols_covered = 0
        self._blocked = False
        self._block_streak = 0

    def _headers(self, *, is_html: bool = False) -> Dict[str, str]:
        base = {
            "User-Agent": BROWSER_UA,
            "Accept-Language": "en-US,en;q=0.9",
            "Accept-Encoding": "gzip, deflate, br",
            "Connection": "keep-alive",
        }
        if is_html:
            return {
                **base,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Upgrade-Insecure-Requests": "1",
                "Sec-Fetch-Dest": "document",
                "Sec-Fetch-Mode": "navigate",
                "Sec-Fetch-Site": "none",
            }
        return {
            **base,
            "Accept": "application/json, text/plain, */*",
            "Referer": f"{self.BASE}{self.WARMUP_PATH}",
            "Origin": self.BASE,
            "Sec-Fetch-Dest": "empty",
            "Sec-Fetch-Mode": "cors",
            "Sec-Fetch-Site": "same-origin",
        }

    def in_cooldown(self) -> bool:
        return self.breaker.state == "OPEN" and time.time() < self.breaker.opened_until

    def cooldown_remaining(self) -> int:
        return self.breaker.cooldown_remaining()

    def reset_cooldown(self) -> None:
        self.breaker.reset()
        self._blocked = False
        self._block_streak = 0

    def _record_failure(
        self,
        reason: str,
        *,
        hard_block: bool = False,
        retry_after: Optional[float] = None,
        error_code: Optional[Any] = None,
    ) -> None:
        self.last_error = reason
        if error_code is not None:
            self.last_error_code = error_code
        self.requests_failed += 1
        if hard_block:
            self._blocked = True
            idx = min(self._block_streak, len(self.BLOCK_BACKOFF_SCHEDULE) - 1)
            self._block_streak += 1
            base_delay = self.BLOCK_BACKOFF_SCHEDULE[idx]
            if retry_after is not None and retry_after > 0:
                base_delay = max(base_delay, retry_after)
            jittered = min(900.0, max(30.0, base_delay * random.uniform(0.85, 1.15)))
            self.breaker.record_failure(reason, hard_trip=True, retry_after=jittered, max_cooldown=900.0)
        else:
            self._blocked = False
            self.breaker.record_failure(reason, hard_trip=False, retry_after=retry_after, max_cooldown=900.0)

    def _record_success(self, symbols: Optional[int] = None) -> None:
        self.last_error = ""
        self.last_error_code = None
        self.last_success_at = time.time()
        self._blocked = False
        self._block_streak = 0
        if symbols is not None:
            self.symbols_covered = symbols
        self.breaker.record_success()

    def health_dict(self) -> Dict[str, Any]:
        if self._blocked or (self.in_cooldown() and self.last_error_code in (401, 403, 404, 429)):
            state = "blocked"
        elif self.breaker.state != "CLOSED" or self.last_error:
            state = "degraded"
        else:
            state = "ok"
        return {
            "state": state,
            "last_success_time": self.last_success_at or None,
            "last_error_code": self.last_error_code,
            "request_counts": {"total": self.requests_total, "failed": self.requests_failed},
            "symbols_covered": self.symbols_covered,
        }

    async def _ensure_client(self) -> Any:
        import httpx

        if self._client is None:
            timeout = httpx.Timeout(connect=4.0, read=8.0, write=5.0, pool=5.0) if hasattr(httpx, "Timeout") else 12.0
            try:
                self._client = httpx.AsyncClient(timeout=timeout, follow_redirects=True, http2=True)
            except ImportError:
                self._client = httpx.AsyncClient(timeout=timeout, follow_redirects=True)
        if time.time() - self._warmed_at > 180:  # refresh cookies every 3 minutes
            try:
                self.requests_total += 1
                resp = await self._client.get(self.BASE + self.WARMUP_PATH, headers=self._headers(is_html=True))
                if resp.status_code == 200:
                    self._warmed_at = time.time()
                else:
                    self.requests_failed += 1
                    log.debug("NSE cookie warm-up returned HTTP %d", resp.status_code)
            except httpx.HTTPError as exc:
                self.requests_failed += 1
                log.debug("NSE cookie warm-up network notice: %s", str(exc)[:80])
        return self._client

    async def _get_json(self, path: str, params: Dict[str, str], respect_cooldown: bool = True) -> Dict[str, Any]:
        import httpx

        if not self.breaker.allow_request(bypass=not respect_cooldown):
            raise ProviderError(f"NSE circuit OPEN ({self.cooldown_remaining()}s remaining): {self.last_error}")
        client = await self._ensure_client()
        self.requests_total += 1
        try:
            resp = await client.get(self.BASE + path, params=params, headers=self._headers())
        except httpx.HTTPError as exc:
            self._record_failure(f"NSE network error: {str(exc)[:80]}", error_code=exc.__class__.__name__)
            raise ProviderError(self.last_error) from exc
        if resp.status_code in (401, 403, 404, 429):
            self._warmed_at = 0.0
            self._record_failure(
                f"NSE blocked the request (HTTP {resp.status_code})",
                hard_block=True,
                retry_after=parse_retry_after(getattr(resp, "headers", None)),
                error_code=resp.status_code,
            )
            raise ProviderError(self.last_error)
        if resp.status_code != 200:
            self._record_failure(f"NSE HTTP {resp.status_code}", error_code=resp.status_code)
            raise ProviderError(self.last_error)
        try:
            data = resp.json()
        except ValueError as exc:
            self._warmed_at = 0.0
            self._record_failure("NSE returned non-JSON (cookie/anti-bot page)", hard_block=True, error_code="NON_JSON")
            raise ProviderError(self.last_error) from exc
        self._record_success()
        return data

    async def fetch(self, wanted: Set[str]) -> Dict[str, Dict[str, Any]]:
        stocks = await self._get_json("/api/equity-stockIndices", {"index": "NIFTY 500"})
        out = parse_nse_stocks(stocks, wanted)
        if any(k in wanted for k in NSE_INDEX_NAMES.values()):
            try:
                indices = await self._get_json("/api/allIndices", {}, respect_cooldown=False)
                out.update(parse_nse_indices(indices, wanted))
            except ProviderError as exc:
                log.warning("NSE indices unavailable: %s", exc)
        if not out:
            raise ProviderError("NSE responded but contained none of the tracked symbols")
        self.symbols_covered = len(out)
        return out

    async def fetch_holidays(self) -> Dict[str, str]:
        payload = await self._get_json("/api/holiday-master", {"type": "trading"}, respect_cooldown=False)
        return parse_nse_holidays(payload)

    async def fetch_market_status(self) -> Optional[Dict[str, Any]]:
        payload = await self._get_json("/api/marketStatus", {}, respect_cooldown=False)
        return parse_nse_market_status(payload)

    async def quote_one(self, symbol: str) -> Optional[Dict[str, Any]]:
        key = f"{symbol}.NS"
        payload = await self._get_json("/api/quote-equity", {"symbol": symbol})
        return parse_nse_quote_equity(payload, key)

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()


class YahooProvider:
    name = "yahoo"
    QUOTE_HOSTS = ("query1.finance.yahoo.com", "query2.finance.yahoo.com")
    CRUMB_COOLDOWN_SECONDS = 600.0

    def __init__(self, key_to_yahoo: Dict[str, str]) -> None:
        self._key_to_yahoo = key_to_yahoo
        self._client: Any = None
        self._crumb = ""
        self._last_crumb_attempt_at = 0.0
        self._quote_host = self.QUOTE_HOSTS[0]
        self.breaker = CircuitBreaker("yahoo", failure_threshold=3, cooldown_seconds=60.0)
        self.last_error = ""
        self.last_error_code: Optional[Any] = None
        self.last_success_at = 0.0
        self.requests_total = 0
        self.requests_failed = 0
        self.symbols_covered = 0
        self._blocked = False

    def in_cooldown(self) -> bool:
        return self.breaker.state == "OPEN" and time.time() < self.breaker.opened_until

    def cooldown_remaining(self) -> int:
        return self.breaker.cooldown_remaining()

    def reset_cooldown(self) -> None:
        self.breaker.reset()
        self._blocked = False

    def _alternate_host(self) -> str:
        idx = self.QUOTE_HOSTS.index(self._quote_host) if self._quote_host in self.QUOTE_HOSTS else 0
        return self.QUOTE_HOSTS[(idx + 1) % len(self.QUOTE_HOSTS)]

    def health_dict(self) -> Dict[str, Any]:
        if self._blocked or (self.in_cooldown() and self.last_error_code in (401, 403, 429)):
            state = "blocked"
        elif self.breaker.state != "CLOSED" or self.last_error:
            state = "degraded"
        else:
            state = "ok"
        return {
            "state": state,
            "last_success_time": self.last_success_at or None,
            "last_error_code": self.last_error_code,
            "request_counts": {"total": self.requests_total, "failed": self.requests_failed},
            "symbols_covered": self.symbols_covered,
        }

    async def _ensure_client(self) -> Any:
        import httpx

        if self._client is None:
            timeout = httpx.Timeout(connect=4.0, read=8.0, write=5.0, pool=5.0) if hasattr(httpx, "Timeout") else 12.0
            self._client = httpx.AsyncClient(
                timeout=timeout,
                follow_redirects=True,
                headers={"User-Agent": BROWSER_UA},
            )
        if not self._crumb:
            now = time.time()
            if self._last_crumb_attempt_at > 0 and now - self._last_crumb_attempt_at < self.CRUMB_COOLDOWN_SECONDS:
                wait_left = int(self.CRUMB_COOLDOWN_SECONDS - (now - self._last_crumb_attempt_at))
                raise ProviderError(f"Yahoo crumb cooldown active ({wait_left}s remaining): {self.last_error}")
            self._last_crumb_attempt_at = now
            try:
                self.requests_total += 1
                await self._client.get("https://fc.yahoo.com")  # sets the consent cookie (404 body is expected)
            except httpx.HTTPError as exc:
                self.requests_failed += 1
                self.last_error_code = exc.__class__.__name__
                self.last_error = f"fc.yahoo.com: {str(exc)[:90]}"
                raise ProviderError(self.last_error) from exc
            last_error = "no quote host configured"
            last_code: Optional[Any] = None
            retry_after: Optional[float] = None
            for host in self.QUOTE_HOSTS:
                try:
                    self.requests_total += 1
                    resp = await self._client.get(f"https://{host}/v1/test/getcrumb")
                except httpx.HTTPError as exc:
                    self.requests_failed += 1
                    last_code = exc.__class__.__name__
                    last_error = f"{host}: {str(exc)[:100]}"
                    continue
                if resp.status_code == 200 and resp.text.strip():
                    self._crumb = resp.text.strip()
                    self._quote_host = host
                    break
                self.requests_failed += 1
                last_code = resp.status_code
                last_error = f"{host}: HTTP {resp.status_code}"
                ra = parse_retry_after(getattr(resp, "headers", None))
                if ra is not None:
                    retry_after = ra if retry_after is None else max(retry_after, ra)
            if not self._crumb:
                self.last_error = f"Yahoo crumb request failed on all quote hosts ({last_error})"
                self.last_error_code = last_code
                self._blocked = last_code in (401, 403, 429)
                delay = max(self.CRUMB_COOLDOWN_SECONDS, retry_after or 0.0) * random.uniform(0.9, 1.1)
                self.breaker.record_failure(self.last_error, hard_trip=True, retry_after=delay, max_cooldown=900.0)
                raise ProviderError(self.last_error)
        return self._client

    async def fetch(self, wanted: Set[str]) -> Dict[str, Dict[str, Any]]:
        import httpx

        if not self.breaker.allow_request():
            raise ProviderError(f"Yahoo circuit OPEN ({self.cooldown_remaining()}s remaining): {self.last_error}")
        symbol_to_key = {self._key_to_yahoo[k]: k for k in wanted if k in self._key_to_yahoo}
        symbols: List[str] = list(symbol_to_key)
        if not symbols:
            return {}
        out: Dict[str, Dict[str, Any]] = {}
        client = await self._ensure_client()
        for i in range(0, len(symbols), 100):
            if i > 0 and not self.breaker.allow_request():
                if out:
                    log.warning("Yahoo circuit opened mid-batch; returning %d partial quotes", len(out))
                    return out
                raise ProviderError(f"Yahoo circuit OPEN ({self.cooldown_remaining()}s remaining): {self.last_error}")
            chunk = symbols[i : i + 100]
            resp = None
            for attempt in (1, 2):
                try:
                    self.requests_total += 1
                    resp = await client.get(
                        f"https://{self._quote_host}/v7/finance/quote",
                        params={"symbols": ",".join(chunk), "crumb": self._crumb},
                    )
                except httpx.HTTPError as exc:
                    self.requests_failed += 1
                    if attempt == 1:
                        self._quote_host = self._alternate_host()
                        continue
                    self.last_error = f"Yahoo network error: {str(exc)[:90]}"
                    self.last_error_code = exc.__class__.__name__
                    self.breaker.record_failure(self.last_error)
                    if out:
                        log.warning("Yahoo chunk error; returning %d partial quotes", len(out))
                        return out
                    raise ProviderError(self.last_error) from exc
                if resp.status_code == 401 and attempt == 1:
                    self.requests_failed += 1
                    self._crumb = ""
                    # Allow one immediate crumb refresh on HTTP 401 invalidation
                    self._last_crumb_attempt_at = 0.0
                    client = await self._ensure_client()
                    continue
                if resp.status_code == 429 and attempt == 1:
                    self.requests_failed += 1
                    self._quote_host = self._alternate_host()
                    continue
                break
            assert resp is not None
            if resp.status_code == 429:
                self.requests_failed += 1
                self.last_error = "Yahoo rate limit (HTTP 429)"
                self.last_error_code = 429
                self._blocked = True
                ra = parse_retry_after(getattr(resp, "headers", None))
                jittered_ra = (ra * random.uniform(0.95, 1.15)) if ra else (120.0 * random.uniform(0.85, 1.15))
                self.breaker.record_failure(
                    self.last_error,
                    hard_trip=True,
                    retry_after=jittered_ra,
                    max_cooldown=900.0,
                )
                raise ProviderError(self.last_error)
            if resp.status_code != 200:
                self.requests_failed += 1
                self.last_error = f"Yahoo HTTP {resp.status_code}"
                self.last_error_code = resp.status_code
                self._blocked = resp.status_code in (401, 403)
                self.breaker.record_failure(self.last_error, hard_trip=resp.status_code >= 500)
                raise ProviderError(self.last_error)
            out.update(parse_yahoo_quotes(resp.json(), symbol_to_key))
        if not out:
            self.last_error = "Yahoo responded but contained none of the tracked symbols"
            self.last_error_code = "EMPTY_RESULT"
            self.breaker.record_failure(self.last_error)
            raise ProviderError(self.last_error)
        self.breaker.record_success()
        self.last_error = ""
        self.last_error_code = None
        self._blocked = False
        self.symbols_covered = len(out)
        self.last_success_at = time.time()
        return out

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()


# --------------------------------------------------------------------------- #
# Upstox API v2/v3 (free Standard tier: up to 5,000 symbols, 500/REST call)
# --------------------------------------------------------------------------- #

UPSTOX_INDEX_INSTRUMENTS: Dict[str, str] = {
    "NIFTY50": "NSE_INDEX|Nifty 50",
    "BANKNIFTY": "NSE_INDEX|Nifty Bank",
    "SENSEX": "BSE_INDEX|SENSEX",
    "FINNIFTY": "NSE_INDEX|Nifty Fin Service",
    "MIDCPNIFTY": "NSE_INDEX|NIFTY MID SELECT",
    "NIFTYIT": "NSE_INDEX|Nifty IT",
    "INDIAVIX": "NSE_INDEX|India VIX",
}


def parse_upstox_quotes(
    payload: Dict[str, Any],
    instrument_to_key: Dict[str, str],
) -> Dict[str, Dict[str, Any]]:
    """Parse Upstox `/v2/market-quote/quotes` JSON into normalized wire ticks."""
    out: Dict[str, Dict[str, Any]] = {}
    data = payload.get("data")
    if not isinstance(data, dict):
        return out
    for raw_k, row in data.items():
        if not isinstance(row, dict):
            continue
        inst_token = str(row.get("instrument_token") or "").strip()
        key = instrument_to_key.get(inst_token)
        if key is None:
            # Upstox response keys use ":" (e.g. NSE_EQ:RELIANCE), fallback match by suffix
            normalized = raw_k.replace(":", "|")
            key = instrument_to_key.get(normalized)
        if key is None:
            continue
        ltp = num(row.get("last_price"))
        ohlc = row.get("ohlc") if isinstance(row.get("ohlc"), dict) else {}
        pc = num(ohlc.get("close"), default=0.0)
        if pc <= 0:
            net_ch = num(row.get("net_change"), default=float("nan"))
            if net_ch == net_ch and ltp > net_ch:
                pc = ltp - net_ch
        ch = num(row.get("net_change"), default=float("nan"))
        ts_raw = row.get("timestamp") or row.get("last_trade_time")
        ts: float = 0.0
        if isinstance(ts_raw, (int, float)) and ts_raw > 0:
            ts = float(ts_raw) / 1000.0 if ts_raw > 1e12 else float(ts_raw)
        elif isinstance(ts_raw, str) and ts_raw.strip():
            s = ts_raw.strip()
            if s.isdigit():
                v = float(s)
                ts = v / 1000.0 if v > 1e12 else v
            else:
                try:
                    ts = datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()
                except ValueError:
                    ts = 0.0
        tick = make_tick(
            key,
            ltp,
            pc,
            ch,
            float("nan"),
            num(ohlc.get("open")),
            num(ohlc.get("high")),
            num(ohlc.get("low")),
            num(row.get("volume")),
            ts,
        )
        if tick is not None:
            tick["src"] = "upstox"
            out[key] = tick
    return out


class UpstoxProvider:
    """Zero-fee Upstox real-time Market Quote provider covering all 500+ NIFTY 500 symbols.

    Activates automatically when UPSTOX_ACCESS_TOKEN is set in the environment.
    Uses ISIN-backed `NSE_EQ|<ISIN>` keys from `nifty500_universe.csv` (100% deterministic)
    and batches up to 500 symbols per HTTPS request with zero extra SDK dependencies.
    """

    name = "upstox"
    delayed = False
    QUOTE_URL = "https://api.upstox.com/v2/market-quote/quotes"
    CHUNK_SIZE = 500

    def __init__(self, key_to_instrument: Dict[str, str], access_token: str = "") -> None:
        self._key_to_instrument = key_to_instrument
        self._access_token = (access_token or os.environ.get("UPSTOX_ACCESS_TOKEN", "")).strip()
        self._client: Any = None
        self.breaker = CircuitBreaker("upstox", failure_threshold=2, cooldown_seconds=30.0)
        self.last_error = ""
        self.last_error_code: Optional[Any] = None
        self.last_success_at = 0.0
        self.requests_total = 0
        self.requests_failed = 0
        self.symbols_covered = 0
        self._blocked = False
        self._token_generation = 0

    @property
    def configured(self) -> bool:
        return bool(self._access_token)

    def set_access_token(self, token: str) -> None:
        self._access_token = (token or "").strip()
        # CE-003: bump token generation so in-flight requests with an old token
        # cannot trip the circuit breaker or overwrite state after rotation.
        self._token_generation += 1
        self.reset_cooldown()

    def cooldown_remaining(self) -> int:
        return self.breaker.cooldown_remaining()

    def reset_cooldown(self) -> None:
        self.breaker.reset()
        self.last_error = ""
        self.last_error_code = None
        self._blocked = False

    def stats(self) -> Dict[str, Any]:
        return {
            "configured": self.configured,
            "state": self.breaker.state,
            "cooldown_remaining": self.cooldown_remaining(),
            "last_success_at": self.last_success_at,
            "last_error": self.last_error,
            "last_error_code": self.last_error_code,
            "request_counts": {"total": self.requests_total, "failed": self.requests_failed},
            "symbols_covered": self.symbols_covered,
        }

    async def _ensure_client(self) -> Any:
        import httpx

        if self._client is None:
            timeout = httpx.Timeout(connect=4.0, read=10.0, write=5.0, pool=5.0) if hasattr(httpx, "Timeout") else 12.0
            self._client = httpx.AsyncClient(
                timeout=timeout,
                follow_redirects=True,
                headers={"Accept": "application/json"},
            )
        return self._client

    async def fetch(self, wanted: Set[str]) -> Dict[str, Dict[str, Any]]:
        import httpx

        if not self.configured:
            return {}
        if not self.breaker.allow_request():
            raise ProviderError(f"Upstox circuit OPEN ({self.cooldown_remaining()}s remaining): {self.last_error}")

        inst_to_key = {
            self._key_to_instrument[k]: k
            for k in wanted
            if k in self._key_to_instrument and self._key_to_instrument[k]
        }
        instruments = list(inst_to_key)
        if not instruments:
            return {}

        client = await self._ensure_client()
        token = self._access_token
        gen = self._token_generation
        out: Dict[str, Dict[str, Any]] = {}
        for i in range(0, len(instruments), self.CHUNK_SIZE):
            chunk = instruments[i : i + self.CHUNK_SIZE]
            self.requests_total += 1
            try:
                # CE-003: pass current Authorization header per request so token rotation takes effect immediately
                resp = await client.get(
                    self.QUOTE_URL,
                    params={"instrument_key": ",".join(chunk)},
                    headers={"Authorization": f"Bearer {token}"},
                )
            except httpx.HTTPError as exc:
                if gen != self._token_generation:
                    raise ProviderError("Upstox token rotated during in-flight request") from exc
                self.requests_failed += 1
                self.last_error = f"Upstox network error: {str(exc)[:90]}"
                self.last_error_code = exc.__class__.__name__
                self.breaker.record_failure(self.last_error)
                if out:
                    return out
                raise ProviderError(self.last_error) from exc

            if resp.status_code in (401, 403):
                if gen != self._token_generation:
                    raise ProviderError("Upstox stale-generation auth failure ignored after rotation")
                self.requests_failed += 1
                self.last_error = f"Upstox auth HTTP {resp.status_code} (token expired or invalid — rotate daily)"
                self.last_error_code = resp.status_code
                self._blocked = True
                self.breaker.record_failure(self.last_error, hard_trip=True, retry_after=300.0, max_cooldown=900.0)
                raise ProviderError(self.last_error)

            if resp.status_code == 429:
                if gen != self._token_generation:
                    raise ProviderError("Upstox stale-generation 429 ignored after rotation")
                self.requests_failed += 1
                self.last_error = "Upstox rate limit (HTTP 429)"
                self.last_error_code = 429
                ra = parse_retry_after(getattr(resp, "headers", None))
                self.breaker.record_failure(self.last_error, hard_trip=True, retry_after=ra or 30.0, max_cooldown=300.0)
                if out:
                    return out
                raise ProviderError(self.last_error)

            if resp.status_code != 200:
                if gen != self._token_generation:
                    raise ProviderError("Upstox stale-generation HTTP error ignored after rotation")
                self.requests_failed += 1
                self.last_error = f"Upstox HTTP {resp.status_code}"
                self.last_error_code = resp.status_code
                self.breaker.record_failure(self.last_error, hard_trip=resp.status_code >= 500)
                if out:
                    return out
                raise ProviderError(self.last_error)

            if gen != self._token_generation:
                raise ProviderError("Upstox stale-generation response discarded before parse after rotation")
            out.update(parse_upstox_quotes(resp.json(), inst_to_key))

        # CE-003 / CE-039: Final generation fence before any state mutation or return
        if gen != self._token_generation:
            raise ProviderError("Upstox stale-generation batch discarded after rotation")

        if not out:
            self.last_error = "Upstox responded with no matching quotes"
            self.last_error_code = "EMPTY_RESULT"
            self.breaker.record_failure(self.last_error)
            raise ProviderError(self.last_error)

        self.breaker.record_success()
        self.last_error = ""
        self.last_error_code = None
        self._blocked = False
        self.symbols_covered = len(out)
        self.last_success_at = time.time()
        return out

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()