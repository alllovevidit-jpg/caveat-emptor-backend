"""
Caveat Emptor backend: FastAPI + a chain of Indian market-data sources.

NIFTY 500 constituent membership is refreshed from the official Nifty Indices CSV
at startup; the bundled 500-stock snapshot is the fallback.

Prices
  Fyers API v3 WebSocket      tick-by-tick for up to 200 instruments (including indices)
  NSE website JSON            near real time, bulk fallback for the full NIFTY 500
  Yahoo Finance batch         delayed, unofficial fallback
Analytics (RSI, moving averages, ATR, beta, 52-week range, 90-day history)
  Real daily candles from Yahoo's chart endpoint, refreshed every 3 hours.

Browser socket  ws://<host>:8000/ws/market  sends:
  {"type": "hello"|"status", ...feed status...}
  {"type": "snapshot", "data": {<key>: <tick>}}           once on connect
  {"type": "analytics", "data": {<key>: <analytics>}}      once on connect, again after each refresh
  {"type": "ticks", "data": [<tick>, ...]}                 coalesced every ~100 ms
and accepts   {"action": "track", "symbols": ["ZENSARTECH.NS", ...]}   to poll extra NSE symbols.

REST
  GET /health
  GET /api/v1/market/lookup/{symbol}     on-demand quote + analytics for any NSE symbol
  GET /api/v1/market/news/{symbol}       real headlines (Google News RSS), shown as published
  GET /api/v1/backtest                   how the buy/sell signals performed on past data (refreshed every 6 h)

Optional protection: set MARKETMIND_API_KEY and every REST call must send header X-API-Key (the WebSocket takes ?key=).

Run (from the backend folder):
    pip install fastapi "uvicorn[standard]" httpx fyers-apiv3
    uvicorn app.live_main:app --port 8000
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import fcntl
import hmac
import html
import secrets
import json
import logging
import os
import random
import re
import threading
import time
from contextlib import asynccontextmanager
from typing import Any, Awaitable, Callable, Dict, List, Optional, Set, Tuple

from urllib.parse import urlencode
from fastapi import Depends, FastAPI, HTTPException, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

try:  # works as a package (uvicorn app.live_main:app) and as a plain script folder
    from .analytics import HistoryFetcher
    from .backtest import run_backtest
    from .market_calendar import DEFAULT_CALENDAR, IST, get_market_session
    from .news import NewsFetcher
    from .state_store import StateStore
    from .providers import (
        BROWSER_UA,
        UPSTOX_INDEX_INSTRUMENTS,
        YAHOO_INDEX_SYMBOLS,
        NseProvider,
        UpstoxProvider,
        YahooProvider,
        compute_freshness_status,
        is_market_open,
        make_daily_close_tick,
        make_tick,
        num,
    )
    from .universe import (
        Constituent,
        NIFTY500_CSV_URL,
        load_nifty500_snapshot,
        parse_nifty500_csv,
        yahoo_symbol_for_constituent,
    )
except ImportError:  # pragma: no cover
    from analytics import HistoryFetcher  # type: ignore
    from backtest import run_backtest  # type: ignore
    from market_calendar import DEFAULT_CALENDAR, IST, get_market_session  # type: ignore
    from news import NewsFetcher  # type: ignore
    from state_store import StateStore  # type: ignore
    from providers import (  # type: ignore
        BROWSER_UA,
        UPSTOX_INDEX_INSTRUMENTS,
        YAHOO_INDEX_SYMBOLS,
        NseProvider,
        UpstoxProvider,
        YahooProvider,
        compute_freshness_status,
        is_market_open,
        make_daily_close_tick,
        make_tick,
        num,
    )
    from universe import (  # type: ignore
        Constituent,
        NIFTY500_CSV_URL,
        load_nifty500_snapshot,
        parse_nifty500_csv,
        yahoo_symbol_for_constituent,
    )

class JsonLogFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: Dict[str, Any] = {
            "timestamp": datetime.fromtimestamp(record.created, timezone.utc).isoformat(timespec="seconds"),
            "level": record.levelname,
            "component": record.name,
            "message": record.getMessage(),
        }
        for field in ("provider", "symbol", "error_type"):
            val = getattr(record, field, None)
            if val is not None:
                payload[field] = val
        if record.exc_info:
            payload["error_type"] = record.exc_info[0].__name__ if record.exc_info[0] else "Exception"
        return json.dumps(payload, separators=(",", ":"))


logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
if os.getenv("SIGNALDESK_JSON_LOGS", "").strip().lower() in ("1", "true", "yes"):
    for _h in logging.getLogger().handlers:
        _h.setFormatter(JsonLogFormatter())
log = logging.getLogger("marketmind")

# --------------------------------------------------------------------------- #
# Instrument universe (NIFTY 500 constituents; Fyers can stream at most 200 instruments)
# --------------------------------------------------------------------------- #

FYERS_PRIORITY_EQUITIES: List[str] = """
HDFCBANK ICICIBANK SBIN KOTAKBANK AXISBANK INDUSINDBK BANKBARODA PNB CANBK UNIONBANK IDFCFIRSTB FEDERALBNK AUBANK BANDHANBNK YESBANK INDIANB
BAJFINANCE BAJAJFINSV HDFCLIFE SBILIFE ICICIPRULI ICICIGI CHOLAFIN SHRIRAMFIN MUTHOOTFIN LICHSGFIN PFC RECLTD JIOFIN SBICARD HDFCAMC
TCS INFY WIPRO HCLTECH TECHM LTM PERSISTENT COFORGE MPHASIS OFSS KPITTECH
MARUTI M&M BAJAJ-AUTO EICHERMOT HEROMOTOCO TVSMOTOR ASHOKLEY BOSCHLTD MOTHERSON BHARATFORG BALKRISIND APOLLOTYRE MRF SONACOMS
RELIANCE ONGC IOC BPCL GAIL COALINDIA NTPC POWERGRID TATAPOWER ADANIGREEN ADANIPOWER NHPC PETRONET OIL JSWENERGY HINDPETRO
TATASTEEL JSWSTEEL HINDALCO VEDL SAIL NMDC JINDALSTEL APLAPOLLO HINDZINC NATIONALUM
HINDUNILVR ITC NESTLEIND BRITANNIA TATACONSUM DABUR GODREJCP MARICO COLPAL VBL UNITDSPR
SUNPHARMA DRREDDY CIPLA DIVISLAB LUPIN AUROPHARMA TORNTPHARM ZYDUSLIFE ALKEM MANKIND APOLLOHOSP MAXHEALTH FORTIS BIOCON
LT ADANIENT ADANIPORTS ULTRACEMCO GRASIM AMBUJACEM SHREECEM ACC SIEMENS ABB HAL BEL BHEL CUMMINSIND POLYCAB HAVELLS
DLF GODREJPROP OBEROIRLTY LODHA PRESTIGE
TITAN ASIANPAINT ETERNAL TRENT DMART NYKAA PAYTM POLICYBZR IRCTC INDIGO PIDILITIND BERGEPAINT PAGEIND
DIXON VOLTAS BLUESTARCO
BHARTIARTL IDEA INDUSTOWER TATACOMM
SRF UPL PIIND DEEPAKNTR TATACHEM NAVINFLUOR
IRFC RVNL MAZDOCK COCHINSHIP BDL
LICI SWIGGY HYUNDAI NAUKRI MCX BSE CDSL ANGELONE IEX TATAELXSI
DELHIVERY JUBLFOOD KALYANKJIL
""".split()

NIFTY500_UNIVERSE: List[Constituent] = load_nifty500_snapshot()
NIFTY500_TICKERS: List[str] = [item["ticker"] for item in NIFTY500_UNIVERSE]
UNIVERSE_SOURCE = "Bundled snapshot"
UNIVERSE_UPDATED_AT = 0.0
INDEX_KEY_TO_FYERS: Dict[str, str] = {
    "NIFTY50": "NSE:NIFTY50-INDEX",
    "BANKNIFTY": "NSE:NIFTYBANK-INDEX",
    "SENSEX": "BSE:SENSEX-INDEX",
    "FINNIFTY": "NSE:FINNIFTY-INDEX",
    "MIDCPNIFTY": "NSE:MIDCPNIFTY-INDEX",
    "NIFTYIT": "NSE:NIFTYIT-INDEX",
    "INDIAVIX": "NSE:INDIAVIX-INDEX",
}
FYERS_STREAM_LIMIT = 200
FYERS_EQUITY_LIMIT = FYERS_STREAM_LIMIT - len(INDEX_KEY_TO_FYERS)
UNIVERSE_METADATA: List[Dict[str, str]] = []
KEY_TO_FYERS: Dict[str, str] = {}
FYERS_TO_KEY: Dict[str, str] = {}
ALL_KEYS: Set[str] = set()
ALL_FYERS_SYMBOLS: List[str] = []
KEY_TO_YAHOO: Dict[str, str] = {}
KEY_TO_UPSTOX: Dict[str, str] = {}
STOCK_KEYS_FOR_HISTORY: Dict[str, str] = {}
STOCK_HISTORY_SERIES: Dict[str, str] = {}
INDEX_HISTORY_CACHE: Dict[str, List[Tuple[float, float, float, float]]] = {}


def install_universe(constituents: List[Constituent]) -> None:
    NIFTY500_TICKERS[:] = [item["ticker"] for item in constituents]
    NIFTY500_UNIVERSE[:] = constituents
    all_keys = [f"{ticker}.NS" for ticker in NIFTY500_TICKERS]
    streamable_tickers = [item["ticker"] for item in constituents if item["series"] == "EQ"]
    equity_keys = [f"{ticker}.NS" for ticker in streamable_tickers]
    equity_fyers = {key: f"NSE:{key[:-3]}-EQ" for key in equity_keys}
    equity_set = set(streamable_tickers)
    priority = [ticker for ticker in FYERS_PRIORITY_EQUITIES if ticker in equity_set]
    priority_set = set(priority)
    priority.extend(ticker for ticker in streamable_tickers if ticker not in priority_set)
    streamed_keys = {f"{ticker}.NS" for ticker in priority[:FYERS_EQUITY_LIMIT]}

    KEY_TO_FYERS.clear()
    KEY_TO_FYERS.update(equity_fyers)
    KEY_TO_FYERS.update(INDEX_KEY_TO_FYERS)
    FYERS_TO_KEY.clear()
    FYERS_TO_KEY.update({value: key for key, value in equity_fyers.items() if key in streamed_keys})
    FYERS_TO_KEY.update({value: key for key, value in INDEX_KEY_TO_FYERS.items()})
    ALL_KEYS.clear()
    ALL_KEYS.update(all_keys)
    ALL_KEYS.update(INDEX_KEY_TO_FYERS)
    ALL_FYERS_SYMBOLS[:] = [
        *(equity_fyers[key] for key in equity_keys if key in streamed_keys),
        *INDEX_KEY_TO_FYERS.values(),
    ]
    KEY_TO_YAHOO.clear()
    KEY_TO_YAHOO.update(
        {
            f"{item['ticker']}.NS": yahoo_symbol_for_constituent(item)
            for item in constituents
        }
    )
    KEY_TO_UPSTOX.clear()
    KEY_TO_UPSTOX.update(UPSTOX_INDEX_INSTRUMENTS)
    KEY_TO_UPSTOX.update(
        {
            f"{item['ticker']}.NS": f"NSE_EQ|{item['isin']}"
            for item in constituents
            if item.get("isin")
        }
    )
    KEY_TO_YAHOO.update(YAHOO_INDEX_SYMBOLS)
    STOCK_KEYS_FOR_HISTORY.clear()
    STOCK_KEYS_FOR_HISTORY.update(
        {
            f"{item['ticker']}.NS": yahoo_symbol_for_constituent(item)
            for item in constituents
        }
    )
    STOCK_HISTORY_SERIES.clear()
    STOCK_HISTORY_SERIES.update(
        {f"{item['ticker']}.NS": item["series"] for item in constituents}
    )
    UNIVERSE_METADATA[:] = [
        {"symbol": item["symbol"], "name": item["name"], "sector": item["sector"]}
        for item in constituents
    ]


install_universe(NIFTY500_UNIVERSE)


async def refresh_official_universe() -> None:
    global UNIVERSE_SOURCE, UNIVERSE_UPDATED_AT
    import httpx

    try:
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
            response = await client.get(NIFTY500_CSV_URL, headers={"User-Agent": BROWSER_UA})
            response.raise_for_status()
    except httpx.HTTPError as exc:
        log.warning("Official NIFTY 500 list unavailable; using bundled snapshot: %s", str(exc)[:120])
        return

    try:
        constituents = parse_nifty500_csv(response.text)
    except ValueError as exc:
        log.warning("Official NIFTY 500 list rejected; using bundled snapshot: %s", exc)
        return

    if {item["ticker"] for item in constituents} != set(NIFTY500_TICKERS):
        install_universe(constituents)
        log.info("Loaded %d current NIFTY 500 constituents from the official list", len(constituents))
    else:
        log.info("Official NIFTY 500 list verified (%d constituents)", len(constituents))
    UNIVERSE_SOURCE = "Official Nifty Indices"
    UNIVERSE_UPDATED_AT = time.time()

SYMBOL_RE = re.compile(r"^[A-Z0-9&\-]{1,20}$")
MAX_EXTRA = 30

FYERS_APP_ID = os.getenv("FYERS_APP_ID", "").strip()
FYERS_ACCESS_TOKEN = os.getenv("FYERS_ACCESS_TOKEN", "").strip()
UPSTOX_API_KEY = os.getenv("UPSTOX_API_KEY", "").strip()
UPSTOX_API_SECRET = os.getenv("UPSTOX_API_SECRET", "").strip()
UPSTOX_REDIRECT_URI = os.getenv(
    "UPSTOX_REDIRECT_URI",
    "https://market-mind-backend-aipk.onrender.com/api/upstox/callback",
).strip()
_DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://caveat-emptor-nse.vercel.app",
    "https://signaldesk-nse.vercel.app",
    "https://market-mind-backend-nine.vercel.app",
]
_env_cors = [
    o.strip().rstrip("/")
    for o in os.getenv("CORS_ORIGINS", "").split(",")
    if o.strip()
]
CORS_ORIGINS = list(dict.fromkeys([*_env_cors, *_DEFAULT_CORS_ORIGINS]))
API_KEY = os.getenv("MARKETMIND_API_KEY", "").strip()
# CE-007: Dedicated operator secret independent of public/read API_KEY (fail-closed if unset)
OPERATOR_API_KEY = os.getenv("OPERATOR_API_KEY", "").strip()
_upstox_oauth_states: Dict[str, float] = {}
READY_MIN_COVERAGE_RATIO = float(os.getenv("READY_MIN_COVERAGE_RATIO", "0.8"))
MAX_CLIENTS = int(os.getenv("MAX_CLIENTS", "100"))
BACKTEST_REFRESH_SECONDS = float(os.getenv("BACKTEST_REFRESH_SECONDS", str(6 * 3600)))
FLUSH_INTERVAL = 0.05
POLL_OPEN_SECONDS = float(os.getenv("POLL_OPEN_SECONDS", "6"))
POLL_UPSTOX_SECONDS = float(os.getenv("POLL_UPSTOX_SECONDS", "2"))
POLL_YAHOO_FALLBACK_SECONDS = float(os.getenv("POLL_YAHOO_FALLBACK_SECONDS", "15"))
POLL_CLOSED_SECONDS = float(os.getenv("POLL_CLOSED_SECONDS", "300"))
ANALYTICS_REFRESH_SECONDS = float(os.getenv("ANALYTICS_REFRESH_SECONDS", str(3 * 3600)))
POLLER_LOCK_PATH = os.getenv("POLLER_LOCK_PATH", "/tmp/signaldesk-poller.lock")

SOURCE_LABELS = {
    "fyers": "Fyers + polling",
    "upstox": "Upstox, live",
    "nse": "NSE, near real-time",
    "yahoo": "Yahoo, delayed",
    "none": "No data source",
}


# --------------------------------------------------------------------------- #
# Hub
# --------------------------------------------------------------------------- #

class MarketHub:
    def __init__(self) -> None:
        self.latest: Dict[str, Dict[str, Any]] = {}
        self.pending: Dict[str, Dict[str, Any]] = {}
        self.analytics: Dict[str, Dict[str, Any]] = {}
        self.analytics_updated_at = 0.0
        self.extra: Set[str] = set()
        self.clients: Set[WebSocket] = set()
        self.last_tick_at = 0.0
        self.fyers_configured = False
        self.fyers_ok = False
        self.fyers_last_tick = 0.0
        self.fyers_started_at = time.time()
        self.fyers_token_rejected = False
        self.poll_source: Optional[str] = None
        self.poll_detail = ""
        self.poll_delayed = False
        self.poll_failing = False
        self.last_poll_attempt_at = 0.0
        self.last_poll_success_at = 0.0
        self.last_poll_error = ""
        self.last_fresh_quote_at = 0.0
        self.note = ""
        self.analytics_note = ""
        self.analytics_restored_at = 0.0
        self.updated_at = 0.0
        self.backtest: Optional[Dict[str, Any]] = None
        self.started_at = time.time()
        self.workers: Dict[str, Dict[str, Any]] = {}
        self.is_poller_leader = True
        self.seq = 0
        self.ws_reconnects = 0
        self.ws_disconnects = 0
        self.fyers_recovery: Dict[str, Any] = {
            "connected": False,
            "reconnect_attempts": 0,
            "failed_snapshot_requests": 0,
            "missing_subscriptions": 0,
            "last_recovery_duration_ms": 0.0,
            "last_recovery_at": 0.0,
        }

    def restore_from_store(self, store: "StateStore") -> int:
        """Load last valid quote snapshot on boot and mark STALE/MARKET_CLOSED until fresh ticks arrive."""
        try:
            cached = store.load_quotes()
        except Exception as exc:  # noqa: BLE001
            log.warning("StateStore warm-restart skipped: %s", exc)
            return 0
        if not cached:
            return 0
        market_open = is_market_open()
        boot_status = "STALE" if market_open else "MARKET_CLOSED"
        restored = 0
        for sym, tick in cached.items():
            if sym in self.latest:
                continue
            self.seq += 1
            tick["freshness_status"] = boot_status
            tick["seq"] = self.seq
            self.latest[sym] = tick
            restored += 1
        if restored:
            log.info("StateStore restored %d cached quotes marked %s", restored, boot_status)
        return restored

    def restore_analytics_from_store(self, store: "StateStore") -> int:
        """Load last persisted analytics snapshot on boot while preserving original age (CE-041)."""
        try:
            if hasattr(store, "load_analytics_with_timestamps"):
                cached, oldest_ts = store.load_analytics_with_timestamps()
            else:
                cached = store.load_analytics()
                oldest_ts = None
        except Exception as exc:  # noqa: BLE001
            log.warning("StateStore analytics warm-restart skipped: %s", exc)
            return 0
        if not cached:
            return 0
        restored = 0
        for sym, item in cached.items():
            if sym not in self.analytics:
                self.analytics[sym] = item
                restored += 1
        if restored:
            self.analytics_restored_at = time.time()
            # CE-041: preserve original persisted calculation timestamp; never stamp 'now'
            if oldest_ts is not None and (self.analytics_updated_at == 0.0 or oldest_ts < self.analytics_updated_at):
                self.analytics_updated_at = oldest_ts
            log.info("StateStore restored %d cached analytics entries (oldest_as_of=%s)", restored, oldest_ts)
        return restored

    def _session_start_epoch(self) -> float:
        now_ist = datetime.now(IST)
        return datetime(now_ist.year, now_ist.month, now_ist.day, 9, 0, 0, tzinfo=IST).timestamp()

    def _is_current_session_tick(self, tick: Dict[str, Any]) -> bool:
        if tick.get("dc"):
            return False
        return float(tick.get("t") or 0.0) >= self._session_start_epoch()

    def ingest(self, tick: Dict[str, Any]) -> None:
        """Runs on the asyncio loop thread. Enforces validation, monotonicity, and freshness tagging."""
        ltp = float(tick.get("ltp") or 0.0)
        hi = float(tick.get("h") or 0.0)
        lo = float(tick.get("l") or 0.0)
        vol = float(tick.get("v") or 0.0)
        if ltp <= 0 or (hi > 0 and lo > 0 and hi < lo) or vol < 0:
            return

        now = time.time()
        market_open = is_market_open()
        ts_est = bool(tick.get("timestamp_is_estimated", tick.get("te", False)))
        raw_ex_ts = tick.get("exchange_timestamp")
        if raw_ex_ts is None and not ts_est:
            raw_t = float(tick.get("t") or 0.0)
            raw_ex_ts = raw_t if raw_t > 0 else None
        ex_ts = None if (ts_est or raw_ex_ts is None or float(raw_ex_ts) <= 0) else float(raw_ex_ts)
        received_at = float(tick.get("received_at") or now)
        provider = str(tick.get("src") or "unknown")
        age_ms: Optional[int] = max(0, int((now - ex_ts) * 1000)) if ex_ts is not None else None
        freshness = compute_freshness_status(
            provider,
            age_ms,
            market_open,
            poll_failing=(self.poll_failing and provider != "fyers"),
            timestamp_is_estimated=ts_est,
            exchange_timestamp=ex_ts,
        )

        old = self.latest.get(tick["s"])
        if old is not None:
            old_ex = old.get("exchange_timestamp")
            old_t = float(old_ex if old_ex is not None else (old.get("t") or 0.0))
            cmp_t = ex_ts if ex_ts is not None else received_at
            if ex_ts is not None and old_ex is not None and ex_ts < float(old_ex):
                return  # never let older exchange data overwrite newer data
            # Never overwrite a fresher LIVE quote with a DELAYED or UNKNOWN fallback quote
            if old.get("freshness_status") == "LIVE" and freshness in ("DELAYED", "UNKNOWN"):
                return
            try:
                from .data_integrity import PROVIDER_RANK as _SRC_RANK
            except ImportError:
                from data_integrity import PROVIDER_RANK as _SRC_RANK  # type: ignore
            old_rank = _SRC_RANK.get(str(old.get("src", "")).lower(), 0)
            new_rank = _SRC_RANK.get(provider.lower(), 0)
            if cmp_t == old_t and new_rank < old_rank:
                return
            if tick["ltp"] == old["ltp"] and tick["v"] == old["v"] and tick["pc"] == old["pc"]:
                if new_rank > old_rank or (ex_ts is not None and (old_ex is None or ex_ts > float(old_ex))):
                    self.seq += 1
                    tick["exchange_timestamp"] = ex_ts
                    tick["exchange_ts"] = ex_ts
                    tick["received_at"] = received_at
                    tick["received_ts"] = received_at
                    tick["timestamp_is_estimated"] = ts_est
                    tick["provider"] = provider
                    tick["quote_age_ms"] = age_ms
                    tick["age_ms"] = age_ms
                    tick["freshness_status"] = freshness
                    tick["seq"] = self.seq
                    self.latest[tick["s"]] = tick
                    if new_rank > old_rank:
                        self.pending[tick["s"]] = tick
                    if not market_open or (not ts_est and self._is_current_session_tick(tick)):
                        self.updated_at = now
                        if not ts_est and self._is_current_session_tick(tick):
                            self.last_fresh_quote_at = now
                return

        self.seq += 1
        tick["exchange_timestamp"] = ex_ts
        tick["exchange_ts"] = ex_ts
        tick["received_at"] = received_at
        tick["received_ts"] = received_at
        tick["timestamp_is_estimated"] = ts_est
        tick["provider"] = provider
        tick["quote_age_ms"] = age_ms
        tick["age_ms"] = age_ms
        tick["freshness_status"] = freshness
        tick["seq"] = self.seq
        self.latest[tick["s"]] = tick
        self.pending[tick["s"]] = tick
        self.last_tick_at = now
        if not market_open or (not ts_est and self._is_current_session_tick(tick)):
            self.updated_at = now
            if not ts_est and self._is_current_session_tick(tick):
                self.last_fresh_quote_at = now

    def fyers_healthy(self) -> bool:
        if not (self.fyers_configured and self.fyers_ok):
            return False
        if not is_market_open():
            return not self.fyers_token_rejected
        return time.time() - max(self.fyers_last_tick, self.fyers_started_at) < 60

    def source(self) -> str:
        if self.fyers_healthy():
            return "fyers"
        return self.poll_source or "none"

    def missing_symbols(self) -> List[str]:
        """Universe stocks that no source has priced. Only meaningful once the feed is clearly working."""
        if len(self.latest) < 20 or time.time() - self.started_at < 45:
            return []
        return sorted(k for k in STOCK_KEYS_FOR_HISTORY if k not in self.latest)

    def max_quote_timestamp(self) -> float:
        if not self.latest:
            return 0.0
        return max(float(t.get("t") or 0.0) for t in self.latest.values())

    def is_stale(self) -> bool:
        """Market open but refresh is failing or no current-session quotes have arrived recently."""
        if not is_market_open():
            return False
        if self.poll_failing and not self.fyers_healthy():
            return True
        if self.updated_at == 0:
            return time.time() - self.started_at > max(45.0, POLL_OPEN_SECONDS * 6)
        stale_window = max(45.0, POLL_OPEN_SECONDS * 6)
        if self.poll_source == "yahoo" and not self.fyers_healthy():
            stale_window = max(90.0, POLL_YAHOO_FALLBACK_SECONDS * 4)
        return time.time() - self.updated_at > stale_window

    def freshness_state(self) -> str:
        src = self.source()
        market_open = is_market_open()
        if not self.latest and src == "none":
            return "unavailable"
        if not market_open:
            return "closed" if self.latest else "unavailable"
        if self.is_stale():
            return "stale"
        if src == "yahoo" or self.poll_delayed:
            return "delayed"
        if src in ("fyers", "upstox", "nse"):
            return "live"
        return "unavailable"

    def active_poll_interval(self) -> float:
        if not is_market_open():
            return POLL_CLOSED_SECONDS
        if upstox.configured and upstox.breaker.state != "OPEN":
            return POLL_UPSTOX_SECONDS
        if nse.in_cooldown() and not self.fyers_healthy():
            return max(POLL_OPEN_SECONDS, POLL_YAHOO_FALLBACK_SECONDS)
        return POLL_OPEN_SECONDS

    def status(self) -> Dict[str, Any]:
        session = get_market_session()
        src = self.source()
        detail = ""
        label = SOURCE_LABELS.get(src, f"Unknown ({src})")
        if src == "fyers":
            detail = f"Fyers streams {len(ALL_FYERS_SYMBOLS)} instruments; market-wide polling covers the remaining constituents."
            if self.poll_detail:
                detail += f" {self.poll_detail}"
        elif src == "upstox":
            detail = self.poll_detail or "Upstox v2 live market quotes covering NIFTY 500 constituents."
        elif src in ("nse", "yahoo"):
            detail = self.poll_detail
            if not self.fyers_configured:
                detail += " Add FYERS_APP_ID / FYERS_ACCESS_TOKEN for true tick-by-tick data."
        if self.poll_delayed:
            if src != "yahoo":
                label = "Fyers + delayed fallback" if src == "fyers" else "NSE + delayed fallback"
            detail += " Some quotes use provider-delayed Yahoo data."
        freshness = self.freshness_state()
        return {
            "source": src,
            "label": label,
            "detail": detail.strip(),
            "note": " ".join(x for x in (self.note, self.analytics_note) if x),
            "delayed": self.poll_delayed or src == "yahoo",
            "freshness": freshness,
            "updatedAt": self.updated_at,
            "lastQuoteAt": self.max_quote_timestamp(),
            "lastPollAttemptAt": self.last_poll_attempt_at,
            "lastPollSuccessAt": self.last_poll_success_at,
            "lastPollError": self.last_poll_error,
            "pollFailing": self.poll_failing,
            "marketOpen": session.is_open,
            "marketPhase": session.phase,
            "session": session.to_dict(),
            "stale": self.is_stale(),
            "missing": self.missing_symbols(),
            "pollIntervalSeconds": self.active_poll_interval(),
            "analyticsRefreshSeconds": ANALYTICS_REFRESH_SECONDS,
            "analyticsUpdatedAt": self.analytics_updated_at,
            "estimatedTimestampCount": sum(bool(tick.get("te")) for tick in self.latest.values()),
            "dailyCloseCount": sum(bool(tick.get("dc")) for tick in self.latest.values()),
            "universeSource": UNIVERSE_SOURCE,
            "universeUpdatedAt": UNIVERSE_UPDATED_AT,
            "universeCount": len(NIFTY500_TICKERS),
        }

    async def _send(self, ws: WebSocket, payload: str) -> bool:
        try:
            await asyncio.wait_for(ws.send_text(payload), timeout=2.0)
            return True
        except Exception:
            return False

    async def broadcast(self, message: Dict[str, Any]) -> None:
        if not self.clients:
            return
        payload = json.dumps(message, separators=(",", ":"))
        clients = list(self.clients)
        results = await asyncio.gather(*(self._send(ws, payload) for ws in clients))
        for ws, ok in zip(clients, results):
            if not ok:
                self.clients.discard(ws)

    async def flush_loop(self) -> None:
        while True:
            self.workers.setdefault("flush", {})["last_heartbeat_at"] = time.time()
            await asyncio.sleep(FLUSH_INTERVAL)
            if not self.pending:
                continue
            batch = list(self.pending.values())
            self.pending.clear()
            await self.broadcast({"type": "ticks", "seq": self.seq, "data": batch})

    def refresh_quote_freshness(
        self,
        now: Optional[float] = None,
        thresholds_ms: Optional[Dict[str, int]] = None,
    ) -> List[Dict[str, Any]]:
        """Dynamically recalculate quote_age_ms and freshness_status across all stored quotes."""
        ts_now = now if now is not None else time.time()
        market_open = is_market_open()
        changed: List[Dict[str, Any]] = []
        for sym, tick in list(self.latest.items()):
            provider = str(tick.get("provider") or tick.get("src") or "unknown")
            ts_est = bool(tick.get("timestamp_is_estimated", tick.get("te", False)))
            ex_ts = tick.get("exchange_timestamp")
            if ex_ts is None and not ts_est:
                raw_t = float(tick.get("t") or 0.0)
                ex_ts = raw_t if raw_t > 0 else None
            age_ms: Optional[int] = max(0, int((ts_now - float(ex_ts)) * 1000)) if ex_ts is not None else None
            provider_failing = (
                (self.poll_failing and provider != "fyers")
                or (provider == "fyers" and self.fyers_configured and not self.fyers_healthy())
            )
            new_status = compute_freshness_status(
                provider,
                age_ms,
                market_open,
                poll_failing=provider_failing,
                timestamp_is_estimated=ts_est,
                exchange_timestamp=ex_ts,
                thresholds_ms=thresholds_ms,
            )
            tick["quote_age_ms"] = age_ms
            tick["age_ms"] = age_ms
            if tick.get("freshness_status") != new_status:
                self.seq += 1
                tick["freshness_status"] = new_status
                tick["seq"] = self.seq
                changed.append(tick)
        return changed

    async def status_loop(self) -> None:
        last_status_json = ""
        last_sent_at = 0.0
        while True:
            self.workers.setdefault("status", {})["last_heartbeat_at"] = time.time()
            await asyncio.sleep(3)
            changed_quotes = self.refresh_quote_freshness()
            if changed_quotes:
                await self.broadcast({"type": "ticks", "seq": self.seq, "data": changed_quotes})
            status_payload = self.status()
            encoded = json.dumps(status_payload, sort_keys=True, separators=(",", ":"))
            now = time.time()
            if encoded != last_status_json or (now - last_sent_at) >= 30.0:
                last_status_json = encoded
                last_sent_at = now
                await self.broadcast({"type": "status", **status_payload})


hub = MarketHub()
state_store = StateStore()
_last_store_prune_day: Optional[str] = None


async def quote_flusher_loop() -> None:
    """Periodically flush latest quotes to SQLite WAL so warm restarts preserve last known state."""
    while True:
        w = hub.workers.setdefault("quote_flusher", {})
        w["last_heartbeat_at"] = time.time()
        await asyncio.sleep(30.0)
        w["last_heartbeat_at"] = time.time()
        if hub.latest:
            try:
                saved = await asyncio.to_thread(state_store.save_quotes, dict(hub.latest))
                if saved:
                    w["last_success_ts"] = time.time()
                    w["last_data_update_ts"] = w["last_success_ts"]
            except Exception as exc:  # noqa: BLE001
                log.warning("quote_flusher failed: %s", exc)


# --------------------------------------------------------------------------- #
# Fyers v3 (WebSocket + one-time REST snapshot)
# --------------------------------------------------------------------------- #

def fyers_tick(key: str, m: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    ltp = num(m.get("ltp"), default=num(m.get("lp")))
    prev = num(m.get("prev_close_price"))
    ts = num(m.get("last_traded_time"), default=num(m.get("exch_feed_time"), default=num(m.get("tt"))))
    chg = m.get("ch")
    chp = m.get("chp")
    return make_tick(
        key, ltp, prev,
        None if chg is None else num(chg),
        None if chp is None else num(chp),
        num(m.get("open_price")), num(m.get("high_price")), num(m.get("low_price")),
        num(m.get("vol_traded_today"), default=num(m.get("volume"))), ts,
    )


class FyersFeed:
    def __init__(self, loop: asyncio.AbstractEventLoop) -> None:
        self.loop = loop
        self.socket: Any = None
        self.active_subscriptions: Set[str] = set()
        self.connected = False
        self._stopped = False
        self._had_disconnect = False
        self._connect_lock = threading.Lock()
        self._snapshot_lock = threading.Lock()
        self._reconnect_timer: Optional[threading.Timer] = None
        self.reconnect_attempts = 0
        self.failed_snapshot_requests = 0
        self.missing_subscriptions = 0
        self.last_recovery_duration_ms = 0.0
        self.last_recovery_at = 0.0

    def _sync_stats(self) -> None:
        hub.fyers_recovery = {
            "connected": self.connected,
            "active_subscriptions": len(self.active_subscriptions),
            "reconnect_attempts": self.reconnect_attempts,
            "failed_snapshot_requests": self.failed_snapshot_requests,
            "missing_subscriptions": self.missing_subscriptions,
            "last_recovery_duration_ms": self.last_recovery_duration_ms,
            "last_recovery_at": self.last_recovery_at,
        }

    def _mark_fyers_stale_async(self) -> None:
        def _refresh() -> None:
            hub.fyers_ok = False
            changed = hub.refresh_quote_freshness()
            if changed and hub.clients:
                asyncio.create_task(hub.broadcast({"type": "ticks", "seq": hub.seq, "data": changed}))

        try:
            self.loop.call_soon_threadsafe(_refresh)
        except RuntimeError:
            pass

    def _schedule_reconnect(self) -> None:
        with self._connect_lock:
            if self._stopped or self.connected:
                return
            if self._reconnect_timer is not None and self._reconnect_timer.is_alive():
                return
            self.reconnect_attempts += 1
            base = min(60.0, float(2 ** min(self.reconnect_attempts - 1, 5)))
            delay = base * random.uniform(0.6, 1.0)
            self._sync_stats()
            log.warning("Scheduling Fyers reconnect #%d in %.1fs", self.reconnect_attempts, delay)
            timer = threading.Timer(delay, self._reconnect_now)
            timer.daemon = True
            self._reconnect_timer = timer
            timer.start()

    def _reconnect_now(self) -> None:
        with self._connect_lock:
            if self._stopped or self.connected:
                return
        self.start()

    def _recover_after_connect(self) -> None:
        started = time.perf_counter()
        self.load_snapshot_blocking()
        self.last_recovery_duration_ms = round((time.perf_counter() - started) * 1000.0, 2)
        self.last_recovery_at = time.time()
        self._sync_stats()

        def _broadcast_snapshot() -> None:
            if not hub.clients or not hub.latest:
                return
            hub.refresh_quote_freshness()
            asyncio.create_task(hub.broadcast({"type": "snapshot", "seq": hub.seq, "data": hub.latest}))

        try:
            self.loop.call_soon_threadsafe(_broadcast_snapshot)
        except RuntimeError:
            pass

    def _on_connect(self) -> None:
        symbols = sorted(set(ALL_FYERS_SYMBOLS))
        self.connected = True
        hub.fyers_ok = True
        self.active_subscriptions = set(symbols)
        self.missing_subscriptions = max(0, len(set(ALL_FYERS_SYMBOLS)) - len(self.active_subscriptions))
        log.info("Fyers socket connected; subscribing to %d symbols", len(symbols))
        if self.socket is not None:
            self.socket.subscribe(symbols=symbols, data_type="SymbolUpdate")
            self.socket.keep_running()
        self._sync_stats()
        if self._had_disconnect or self.reconnect_attempts > 0:
            threading.Thread(target=self._recover_after_connect, name="fyers-recover", daemon=True).start()
            self._had_disconnect = False

    def _on_message(self, msg: Any) -> None:
        if not isinstance(msg, dict):
            return
        key = FYERS_TO_KEY.get(str(msg.get("symbol")))
        if key is None or "ltp" not in msg:
            return
        tick = fyers_tick(key, msg)
        if tick is None:
            return
        tick["src"] = "fyers"
        self.connected = True
        now_tick = time.time()

        def _apply_fyers_tick() -> None:
            hub.fyers_ok = True
            hub.fyers_last_tick = now_tick
            hub.ingest(tick)

        try:
            self.loop.call_soon_threadsafe(_apply_fyers_tick)
        except RuntimeError:
            pass

    def _on_error(self, err: Any) -> None:
        log.error("Fyers socket error: %s", err)
        self.connected = False
        self._had_disconnect = True
        self._mark_fyers_stale_async()
        self._sync_stats()

    def _on_close(self, msg: Any) -> None:
        log.warning("Fyers socket closed: %s", msg)
        self.connected = False
        self._had_disconnect = True
        self._mark_fyers_stale_async()
        self._schedule_reconnect()

    def load_snapshot_blocking(self) -> None:
        if not self._snapshot_lock.acquire(blocking=False):
            log.info("Fyers REST snapshot already in progress; skipping duplicate request")
            return
        try:
            from fyers_apiv3 import fyersModel

            fy = fyersModel.FyersModel(client_id=FYERS_APP_ID, is_async=False, token=FYERS_ACCESS_TOKEN, log_path="")
            loaded = 0
            for i in range(0, len(ALL_FYERS_SYMBOLS), 50):
                chunk = ALL_FYERS_SYMBOLS[i : i + 50]
                try:
                    resp = fy.quotes(data={"symbols": ",".join(chunk)})
                except Exception as exc:  # noqa: BLE001
                    self.failed_snapshot_requests += 1
                    log.error("Fyers quotes request failed: %s", exc)
                    continue
                if not isinstance(resp, dict) or resp.get("s") != "ok":
                    self.failed_snapshot_requests += 1
                    msg = (resp or {}).get("message", "unknown error") if isinstance(resp, dict) else "bad response"
                    log.error("Fyers rejected the request: %s", resp)
                    note_msg = f"Fyers rejected the request ({msg}). Tokens expire daily - generate a new one. Using the fallback feed."

                    def _set_rejected(n: str = note_msg) -> None:
                        hub.fyers_token_rejected = True
                        hub.fyers_ok = False
                        hub.note = n

                    try:
                        self.loop.call_soon_threadsafe(_set_rejected)
                    except RuntimeError:
                        pass
                    self._sync_stats()
                    return
                for item in resp.get("d", []):
                    key = FYERS_TO_KEY.get(str(item.get("n")))
                    values = item.get("v")
                    if key is None or not isinstance(values, dict):
                        continue
                    tick = fyers_tick(key, values)
                    if tick is not None:
                        tick["src"] = "fyers"
                        loaded += 1
                        try:
                            self.loop.call_soon_threadsafe(hub.ingest, tick)
                        except RuntimeError:
                            pass
            if loaded:
                def _set_ok() -> None:
                    hub.fyers_token_rejected = False
                    hub.fyers_ok = True
                    hub.note = ""

                try:
                    self.loop.call_soon_threadsafe(_set_ok)
                except RuntimeError:
                    pass
            self._sync_stats()
            log.info("Fyers REST snapshot: %d/%d symbols", loaded, len(ALL_FYERS_SYMBOLS))
        finally:
            self._snapshot_lock.release()

    def start(self) -> None:
        with self._connect_lock:
            if self._stopped or self.connected:
                return
            from fyers_apiv3.FyersWebsocket import data_ws

            if self.socket is not None:
                try:
                    self.socket.close_connection()
                except Exception:
                    pass
            self.socket = data_ws.FyersDataSocket(
                access_token=f"{FYERS_APP_ID}:{FYERS_ACCESS_TOKEN}",
                log_path="",
                litemode=False,
                write_to_file=False,
                reconnect=False,
                on_connect=self._on_connect,
                on_close=self._on_close,
                on_error=self._on_error,
                on_message=self._on_message,
            )
            threading.Thread(target=self.socket.connect, name="fyers-ws", daemon=True).start()

    def stop(self) -> None:
        self._stopped = True
        if self._reconnect_timer is not None:
            self._reconnect_timer.cancel()
        try:
            if self.socket is not None:
                self.socket.close_connection()
        except Exception as exc:  # noqa: BLE001
            log.warning("Error closing Fyers socket: %s", exc)


# --------------------------------------------------------------------------- #
# Polling chain (NSE -> Yahoo), extra symbols, analytics
# --------------------------------------------------------------------------- #

upstox = UpstoxProvider(KEY_TO_UPSTOX)
nse = NseProvider()
yahoo = YahooProvider(KEY_TO_YAHOO)
history = HistoryFetcher(BROWSER_UA, nse_get=nse._get_json, store=state_store)
news = NewsFetcher(BROWSER_UA)


def seed_closed_market_quotes() -> int:
    if is_market_open():
        return 0

    seeded = 0
    for key_to_yahoo, candle_cache, previous_close_cache in (
        (STOCK_KEYS_FOR_HISTORY, history.candle_cache, None),
        (YAHOO_INDEX_SYMBOLS, INDEX_HISTORY_CACHE, history.previous_close_cache),
    ):
        for key, yahoo_symbol in key_to_yahoo.items():
            previous_close = (
                previous_close_cache.get(yahoo_symbol)
                if previous_close_cache is not None
                else None
            )
            tick = make_daily_close_tick(
                key, candle_cache.get(yahoo_symbol, []), previous_close
            )
            existing = hub.latest.get(key)
            if tick is None or (existing is not None and tick["t"] <= existing["t"]):
                continue
            hub.ingest(tick)
            seeded += 1

    cached_yahoo = [tick for tick in hub.latest.values() if tick.get("src") == "yahoo"]
    if cached_yahoo and hub.poll_source is None and not hub.fyers_healthy():
        hub.poll_source = "yahoo"
        hub.poll_delayed = True
        hub.poll_detail = "Last available Yahoo daily closes; market closed, not intraday."
        hub.note = ""
        cached_timestamp = max(tick["t"] for tick in cached_yahoo)
        hub.updated_at = cached_timestamp
        hub.last_tick_at = cached_timestamp
    return seeded


async def refresh_index_history() -> bool:
    if is_market_open():
        return True

    indices = list(YAHOO_INDEX_SYMBOLS.items())
    candles_by_index = await asyncio.gather(
        *(history.candles(yahoo_symbol) for _, yahoo_symbol in indices)
    )
    missing: List[str] = []
    for (key, yahoo_symbol), candles in zip(indices, candles_by_index):
        if candles:
            INDEX_HISTORY_CACHE[yahoo_symbol] = candles
        else:
            missing.append(key)

    if missing:
        log.warning("Daily history unavailable for market indices: %s", ", ".join(missing))
    seed_closed_market_quotes()
    return not missing


async def index_history_loop() -> None:
    while True:
        hub.workers.setdefault("index_history", {})["last_heartbeat_at"] = time.time()
        if is_market_open():
            session = get_market_session()
            sleep_for = min(300.0, float((session.seconds_until_close or 60) + 5))
            await asyncio.sleep(max(POLL_OPEN_SECONDS, sleep_for))
            continue

        complete = await refresh_index_history()
        await asyncio.sleep(ANALYTICS_REFRESH_SECONDS if complete else 300)


def _fresh_fyers_keys(now: float) -> Set[str]:
    if not hub.fyers_healthy():
        return set()
    cutoff = now - 45.0
    return {
        key
        for key in FYERS_TO_KEY.values()
        if (tick := hub.latest.get(key)) is not None
        and tick.get("src") == "fyers"
        and float(tick.get("t") or 0.0) >= cutoff
    }


async def run_poll_cycle(providers: List[Any]) -> Dict[str, int]:
    now = time.time()
    hub.last_poll_attempt_at = now
    market_open = is_market_open()
    missing = set(ALL_KEYS)
    if market_open:
        missing -= _fresh_fyers_keys(now)
    counts: Dict[str, int] = {}
    errors: Dict[str, str] = {}
    current_session_ticks = 0

    for provider in providers:
        if not missing:
            break
        try:
            got = await asyncio.wait_for(provider.fetch(missing), timeout=30)
        except Exception as exc:  # noqa: BLE001
            errors[provider.name] = str(exc)[:140] or exc.__class__.__name__
            log.warning("%s failed: %s", provider.name, errors[provider.name])
            continue
        for tick in got.values():
            tick["src"] = provider.name
            if hub._is_current_session_tick(tick):
                current_session_ticks += 1
            hub.ingest(tick)
        counts[provider.name] = len(got)
        missing -= set(got)

    if counts:
        hub.last_poll_success_at = time.time()
        hub.poll_source = max(counts, key=lambda k: counts[k])
        hub.poll_delayed = counts.get("yahoo", 0) > 0
        parts = [f"{n.upper()} {c}" for n, c in counts.items()]
        cadence = int(hub.active_poll_interval())
        hub.poll_detail = (
            f"Polled every {cadence}s during market hours ({', '.join(parts)} symbols)."
            if market_open
            else f"Last market snapshot ({', '.join(parts)} symbols); market closed."
        )
        if market_open and current_session_ticks == 0 and not hub.fyers_healthy():
            hub.poll_failing = True
            hub.last_poll_error = "Providers returned prior-session quotes while the market is open."
            hub.note = "Refresh returned prior-session quotes; holding last valid values and marking quotes stale."
        else:
            hub.poll_failing = False
            hub.last_poll_error = ""
            hub.note = ""  # symbols nobody could price are reported in status["missing"], not as a banner
        if missing:
            log.warning("no source priced %d symbols: %s", len(missing), ", ".join(sorted(k[:-3] for k in missing if k.endswith('.NS'))[:20]))
        if not market_open:
            hub.updated_at = hub.max_quote_timestamp() or time.time()
    else:
        why = "; ".join(f"{k}: {v}" for k, v in errors.items()) or "no provider configured"
        if market_open:
            hub.poll_failing = True
            hub.last_poll_error = why
            if hub.latest:
                hub.note = (
                    f"Latest refresh failed ({why}); showing retained last valid quotes marked stale."
                )
            else:
                hub.poll_source = None
                hub.poll_detail = ""
                hub.note = (
                    f"No data source reachable ({why}). Check the backend's internet access, "
                    "or set FYERS_APP_ID / FYERS_ACCESS_TOKEN."
                )
        else:
            seed_closed_market_quotes()
            hub.poll_failing = False
            if hub.latest:
                hub.last_poll_error = ""
                hub.poll_source = hub.poll_source or "yahoo"
                hub.poll_detail = hub.poll_detail or "Last available trading session quotes; market closed."
                hub.note = ""
            else:
                hub.last_poll_error = why
                hub.poll_source = None
                hub.poll_detail = ""
                hub.note = (
                    "Market closed; waiting for historical daily closes to finish loading for the last session."
                )
    seed_closed_market_quotes()
    return counts


async def poll_loop(providers: List[Any], feed: Optional[FyersFeed] = None) -> None:
    global _last_store_prune_day

    was_open: Optional[bool] = None
    last_closed_poll = 0.0
    last_fyers_restart = 0.0
    while True:
        hub.workers.setdefault("poll", {})["last_heartbeat_at"] = time.time()
        session = get_market_session()
        now_open = session.is_open
        if not now_open:
            today = datetime.now(IST).date().isoformat()
            if _last_store_prune_day != today:
                _last_store_prune_day = today
                try:
                    await asyncio.to_thread(state_store.prune_and_checkpoint, retention_days=400)
                except Exception as exc:  # noqa: BLE001
                    log.warning("Daily SQLite maintenance failed: %s", exc)

        if was_open is False and now_open:
            log.info("NSE market opened (%s): resetting provider cooldowns and starting active polling.", session.phase)
            upstox.reset_cooldown()
            nse.reset_cooldown()
            yahoo.reset_cooldown()
            hub.poll_failing = False
            hub.note = ""
            if feed is not None and hub.fyers_configured and not hub.fyers_token_rejected:
                try:
                    loop = asyncio.get_running_loop()
                    loop.run_in_executor(None, feed.load_snapshot_blocking)
                except Exception:  # noqa: BLE001
                    log.exception("failed to refresh Fyers snapshot at market open")

        if (
            now_open
            and feed is not None
            and hub.fyers_configured
            and not hub.fyers_token_rejected
            and not hub.fyers_healthy()
            and time.time() - last_fyers_restart > 120
        ):
            last_fyers_restart = time.time()
            log.warning("Fyers stream inactive during market hours; attempting reconnect.")
            try:
                feed.stop()
                hub.fyers_started_at = time.time()
                feed.start()
            except Exception:  # noqa: BLE001
                log.exception("Fyers restart attempt failed")

        just_closed = was_open is True and not now_open
        closed_interval = max(POLL_CLOSED_SECONDS, 3600.0)
        should_poll = (
            now_open
            or just_closed
            or len(hub.latest) < 20
            or (time.time() - last_closed_poll >= closed_interval)
        )
        if should_poll:
            try:
                active_providers = [p for p in providers if p is not upstox or upstox.configured]
                await run_poll_cycle(active_providers)
                if not now_open:
                    last_closed_poll = time.time()
            except Exception as exc:  # noqa: BLE001
                hub.poll_failing = True
                hub.last_poll_error = str(exc)[:140]
                log.exception("poll cycle crashed")

        was_open = now_open
        if now_open:
            sleep_for = hub.active_poll_interval()
        else:
            until_open = session.seconds_until_open
            if until_open is not None and until_open <= closed_interval:
                sleep_for = max(1.0, float(until_open) + 0.5)
            else:
                sleep_for = closed_interval
        await asyncio.sleep(sleep_for)


async def calendar_loop() -> None:
    """Keeps official NSE holidays and live marketStatus (special sessions) up to date."""
    last_holiday_sync = 0.0
    while True:
        hub.workers.setdefault("calendar", {})["last_heartbeat_at"] = time.time()
        now = time.time()
        if not nse.in_cooldown():
            if now - last_holiday_sync >= 12 * 3600:
                try:
                    holidays = await asyncio.wait_for(nse.fetch_holidays(), timeout=15)
                    if holidays:
                        DEFAULT_CALENDAR.update_from_nse_holidays(holidays, fetched_at=now)
                        last_holiday_sync = now
                        log.info("Synced %d official NSE trading holidays", len(holidays))
                except Exception as exc:  # noqa: BLE001
                    log.info("NSE holiday-master unavailable (%s); using local calendar", str(exc)[:80])
            try:
                status_info = await asyncio.wait_for(nse.fetch_market_status(), timeout=10)
                if status_info:
                    DEFAULT_CALENDAR.record_live_market_status(status_info, now_epoch=now)
            except Exception as exc:  # noqa: BLE001
                log.debug("NSE marketStatus check skipped: %s", str(exc)[:80])

        session = get_market_session()
        if session.phase == "PRE_OPEN":
            await asyncio.sleep(30)
        elif session.is_open:
            await asyncio.sleep(180)
        else:
            await asyncio.sleep(900)


async def fetch_extra_tick(key: str) -> Optional[Dict[str, Any]]:
    """Fetch one quote outside the current NIFTY 500 constituent list."""
    symbol = key[:-3]
    try:
        tick = await asyncio.wait_for(nse.quote_one(symbol), timeout=15)
        if tick:
            tick["src"] = "nse"
            return tick
    except Exception as exc:  # noqa: BLE001
        log.info("NSE quote for %s failed (%s); trying Yahoo", symbol, str(exc)[:80])
    KEY_TO_YAHOO.setdefault(key, key)
    try:
        got = await asyncio.wait_for(yahoo.fetch({key}), timeout=15)
        tick = got.get(key)
        if tick:
            tick["src"] = "yahoo"
        return tick
    except Exception as exc:  # noqa: BLE001
        log.info("Yahoo quote for %s failed: %s", symbol, str(exc)[:80])
        return None


async def extras_loop() -> None:
    """Keeps user-searched symbols fresh with bounded concurrency, independent of the main feed."""
    sem = asyncio.Semaphore(4)

    async def _poll_one(key: str) -> None:
        async with sem:
            tick = await fetch_extra_tick(key)
            if tick:
                tick.pop("name", None)
                hub.ingest(tick)

    while True:
        hub.workers.setdefault("extras", {})["last_heartbeat_at"] = time.time()
        await asyncio.sleep(10 if is_market_open() else 60)
        keys = list(hub.extra)
        if not keys:
            continue
        for i in range(0, len(keys), 8):
            hub.workers.setdefault("extras", {})["last_heartbeat_at"] = time.time()
            await asyncio.gather(*(_poll_one(k) for k in keys[i : i + 8]), return_exceptions=True)


async def analytics_loop() -> None:
    """Loads history in batches; failed symbols retry sooner than full-universe refreshes."""
    last_full_attempt_at = 0.0
    retry_symbols: Set[str] = set()
    while True:
        hub.workers.setdefault("analytics", {})["last_heartbeat_at"] = time.time()
        items = list(STOCK_KEYS_FOR_HISTORY.items())
        full_refresh = last_full_attempt_at == 0 or time.time() - last_full_attempt_at >= ANALYTICS_REFRESH_SECONDS
        if full_refresh:
            last_full_attempt_at = time.time()
        else:
            items = [(key, symbol) for key, symbol in items if key not in hub.analytics or key in retry_symbols]
        if not items:
            await asyncio.sleep(ANALYTICS_REFRESH_SECONDS)
            continue

        history.last_error = ""
        total = 0
        failed_symbols: Set[str] = set()
        try:
            for i in range(0, len(items), 24):
                batch = dict(items[i : i + 24])
                data = await history.fetch_many(batch, series_by_key=STOCK_HISTORY_SERIES)
                if data:
                    hub.analytics.update(data)
                    total += len(data)
                    await hub.broadcast({"type": "analytics", "data": data})
                seed_closed_market_quotes()
                failed_symbols.update(set(batch) - set(data))
            if total:
                await asyncio.to_thread(state_store.save_analytics, dict(hub.analytics))
                if full_refresh:
                    hub.analytics_updated_at = time.time()
            missing = set(STOCK_KEYS_FOR_HISTORY) - set(hub.analytics)
            insufficient = {
                key for key in missing if key in history.insufficient_history
            }
            retry_symbols = (failed_symbols | missing) - insufficient
            if insufficient and not retry_symbols:
                details = ", ".join(
                    f"{key} ({history.insufficient_history[key]}/20 sessions)"
                    for key in sorted(insufficient)
                )
                hub.analytics_note = (
                    f"Technical indicators need at least 20 daily candles. "
                    f"History is still building for {details}; quote data remains available. "
                    "Rechecking on the normal 3-hour refresh."
                )
            elif insufficient or retry_symbols:
                note_parts = []
                if insufficient:
                    details = ", ".join(
                        f"{key} ({history.insufficient_history[key]}/20 sessions)"
                        for key in sorted(insufficient)
                    )
                    note_parts.append(f"History is still building for {details}")
                if retry_symbols:
                    note_parts.append(
                        f"{len(retry_symbols)} other symbol(s) will be retried in 5 minutes "
                        f"(last error: {history.last_error or 'no history returned'})"
                    )
                hub.analytics_note = (
                    " ".join(note_parts) + "."
                )
            else:
                hub.analytics_note = ""
        except Exception:  # noqa: BLE001
            log.exception("analytics refresh crashed")
            retry_symbols.update(key for key, _ in items if key not in hub.analytics)
        await asyncio.sleep(300 if retry_symbols else ANALYTICS_REFRESH_SECONDS)


async def backtest_loop() -> None:
    """Re-runs the signal backtest on the candles the analytics loop has cached. CPU work runs off the event loop."""
    if os.getenv("BACKTEST_OFFLOAD_DISABLED", "").lower() in ("1", "true", "yes"):
        log.info("backtest_loop disabled via BACKTEST_OFFLOAD_DISABLED (external worker mode)")
        while True:
            hub.workers.setdefault("backtest", {})["last_heartbeat_at"] = time.time()
            await asyncio.sleep(3600)
    while True:
        hub.workers.setdefault("backtest", {})["last_heartbeat_at"] = time.time()
        await asyncio.sleep(60)
        minimum_coverage = max(20, int(len(STOCK_KEYS_FOR_HISTORY) * 0.9))
        if hub.analytics_updated_at == 0 or len(history.candle_cache) < minimum_coverage:
            continue
        # Separate heavy compute from live market-hour spikes once a baseline backtest exists
        if hub.backtest is not None and is_market_open():
            await asyncio.sleep(300)
            continue
        try:
            snapshot = dict(history.candle_cache)
            hub.backtest = await asyncio.to_thread(run_backtest, snapshot)
            _response_cache.pop("backtest", None)
            log.info("backtest: %s", hub.backtest["verdict_text"][:120])
        except Exception:  # noqa: BLE001
            log.exception("backtest crashed")
        await asyncio.sleep(BACKTEST_REFRESH_SECONDS)


class RateLimiter:
    """Small in-memory sliding window per (client, bucket). Enough to stop a runaway script from hammering NSE through you."""

    def __init__(self) -> None:
        self.hits: Dict[tuple, List[float]] = {}

    def check(self, client: str, bucket: str, limit: int, window: float = 60.0) -> None:
        now = time.time()
        key = (client, bucket)
        recent = [t for t in self.hits.get(key, []) if now - t < window]
        if len(recent) >= limit:
            raise HTTPException(status_code=429, detail="Too many requests. Wait a minute and try again.")
        recent.append(now)
        self.hits[key] = recent
        if len(self.hits) > 5000:  # bound memory
            self.hits = {k: v for k, v in self.hits.items() if v and now - v[-1] < window}


limiter = RateLimiter()


def _client_id(request: Request) -> str:
    return request.client.host if request.client else "unknown"


async def require_key(request: Request) -> None:
    if not API_KEY:
        return
    given = request.headers.get("x-api-key", "") or request.query_params.get("key", "")
    if not hmac.compare_digest(given.encode(), API_KEY.encode()):
        raise HTTPException(status_code=401, detail="Missing or wrong API key.")


async def run_supervised(
    name: str,
    coro_factory: Callable[[], Awaitable[None]],
    expected_interval: float = 60.0,
    *,
    max_stuck_s: Optional[float] = None,
    watchdog_poll_s: float = 5.0,
    market_hours_only: bool = False,
) -> None:
    """Keep a background worker alive across crashes AND frozen/stuck hangs without duplicate instances."""
    restarts = 0
    while True:
        state = hub.workers.setdefault(
            name,
            {
                "status": "starting",
                "running": False,
                "restarts": 0,
                "restart_history": [],
                "consecutive_failures": 0,
                "last_started_at": 0.0,
                "last_heartbeat_at": 0.0,
                "last_success_ts": 0.0,
                "last_data_update_ts": 0.0,
                "last_duration_ms": 0.0,
                "current_execution_duration_ms": 0.0,
                "expected_interval_s": float(expected_interval),
                "max_execution_s": float(max_stuck_s if max_stuck_s is not None else max(15.0, expected_interval * 2.5)),
                "is_stuck": False,
                "last_error": "",
            },
        )
        started = time.time()
        deadline_s = float(max_stuck_s if max_stuck_s is not None else max(15.0, expected_interval * 2.5))
        state["status"] = "running"
        state["running"] = True
        state["last_started_at"] = started
        state["last_heartbeat_at"] = started
        state["expected_interval_s"] = float(expected_interval)
        state["max_execution_s"] = deadline_s
        state["is_stuck"] = False
        state["current_execution_duration_ms"] = 0.0

        worker_task = asyncio.create_task(coro_factory())
        try:
            while not worker_task.done():
                done, _ = await asyncio.wait({worker_task}, timeout=watchdog_poll_s)
                now = time.time()
                state["current_execution_duration_ms"] = round((now - started) * 1000.0, 2)
                if done:
                    break
                if market_hours_only and not is_market_open():
                    continue
                hb = max(float(state.get("last_heartbeat_at") or 0.0), started)
                if (now - hb) > deadline_s:
                    restarts += 1
                    state["status"] = "stuck_restarting"
                    state["running"] = False
                    state["is_stuck"] = True
                    state["restarts"] = restarts
                    state["consecutive_failures"] = int(state.get("consecutive_failures") or 0) + 1
                    state["last_error"] = f"stuck_timeout ({now - hb:.1f}s > {deadline_s:.1f}s)"
                    hist = list(state.get("restart_history") or [])
                    hist.append({"ts": now, "reason": "stuck_timeout", "duration_ms": state["current_execution_duration_ms"]})
                    state["restart_history"] = hist[-10:]
                    log.error("Worker '%s' appears stuck (no heartbeat for %.1fs); cancelling and restarting", name, now - hb)
                    worker_task.cancel()
                    await asyncio.gather(worker_task, return_exceptions=True)
                    raise RuntimeError(state["last_error"])

            await worker_task
            state["status"] = "stopped"
            state["running"] = False
            state["last_success_ts"] = time.time()
            state["last_duration_ms"] = round((time.time() - started) * 1000.0, 2)
            state["consecutive_failures"] = 0
            return
        except asyncio.CancelledError:
            worker_task.cancel()
            await asyncio.gather(worker_task, return_exceptions=True)
            state["status"] = "cancelled"
            state["running"] = False
            raise
        except Exception as exc:  # noqa: BLE001
            if not state["is_stuck"]:
                restarts += 1
                state["status"] = "crashed"
                state["running"] = False
                state["restarts"] = restarts
                state["consecutive_failures"] = int(state.get("consecutive_failures") or 0) + 1
                state["last_duration_ms"] = round((time.time() - started) * 1000.0, 2)
                state["last_error"] = str(exc)[:160] or exc.__class__.__name__
                hist = list(state.get("restart_history") or [])
                hist.append({"ts": time.time(), "reason": state["last_error"], "duration_ms": state["last_duration_ms"]})
                state["restart_history"] = hist[-10:]
            backoff = min(30.0, float(2 ** min(restarts, 5)))
            log.exception("Worker '%s' crashed (restart #%d in %.0fs)", name, restarts, backoff)
            await asyncio.sleep(backoff)


def _acquire_poller_lock() -> Optional[Any]:
    """Prevent duplicate polling if the server is accidentally started with multiple worker processes."""
    if os.getenv("DISABLE_POLLER_LOCK", "").strip().lower() in ("1", "true", "yes"):
        return None
    try:
        fh = open(POLLER_LOCK_PATH, "w", encoding="utf-8")
        fcntl.flock(fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        fh.write(str(os.getpid()))
        fh.flush()
        return fh
    except OSError:
        return False


# --------------------------------------------------------------------------- #
# App wiring
# --------------------------------------------------------------------------- #

STATIC_EOD_STATE: Dict[str, Any] = {
    "loaded": False,
    "loaded_at": None,
    "symbols": 0,
    "path": "",
    "error": None,
}


def load_static_eod_snapshot(target_hub: MarketHub) -> int:
    """Hydrate missing quotes/analytics from static Phase D2 snapshot.json on ephemeral cloud boots."""
    env_path = os.getenv("SIGNALDESK_STATIC_SNAPSHOT_PATH", "").strip()
    candidates = [env_path] if env_path else [
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "public", "data", "snapshot.json")),
        os.path.abspath(os.path.join(os.path.dirname(__file__), "static_snapshot.json")),
    ]
    snap_path = next((p for p in candidates if p and os.path.isfile(p)), "")
    if not snap_path:
        return 0
    try:
        with open(snap_path, "r", encoding="utf-8") as fh:
            payload = json.load(fh)
    except Exception as exc:  # noqa: BLE001
        STATIC_EOD_STATE["error"] = exc.__class__.__name__
        log.warning("Failed to load static EOD snapshot %s: %s", snap_path, exc)
        return 0

    symbols_map = payload.get("symbols") if isinstance(payload, dict) and isinstance(payload.get("symbols"), dict) else (
        payload if isinstance(payload, dict) else {}
    )
    if not symbols_map:
        return 0

    boot_status = "STALE" if is_market_open() else "MARKET_CLOSED"
    loaded = 0
    for sym, entry in symbols_map.items():
        if not isinstance(entry, dict):
            continue
        key = sym if (sym.endswith(".NS") or sym.endswith(".BO") or sym in INDEX_KEY_TO_FYERS) else f"{sym}.NS"
        close = num(entry.get("close") or entry.get("ltp"))
        prev = num(entry.get("prevClose") or entry.get("pc")) or close
        if close <= 0:
            continue
        if key not in target_hub.latest:
            tick = make_tick(
                key,
                close,
                prev,
                None,
                None,
                num(entry.get("open")) or prev,
                num(entry.get("high")) or close,
                num(entry.get("low")) or close,
                num(entry.get("volume")),
                float(entry.get("ts") or 0.0),
            )
            if tick is not None:
                tick["dc"] = True
                tick["src"] = "nse_eod"
                tick["freshness_status"] = boot_status
                if num(entry.get("h52")) > 0:
                    tick["y52h"] = num(entry.get("h52"))
                if num(entry.get("l52")) > 0:
                    tick["y52l"] = num(entry.get("l52"))
                target_hub.seq += 1
                tick["seq"] = target_hub.seq
                target_hub.latest[key] = tick
                loaded += 1
        if key not in target_hub.analytics and any(entry.get(k) is not None for k in ("sma20", "sma50", "rsi14", "atr14")):
            target_hub.analytics[key] = {
                "r": entry.get("rsi14"),
                "s20": entry.get("sma20"),
                "s50": entry.get("sma50"),
                "atr": entry.get("atr14"),
                "h": entry.get("h52"),
                "l": entry.get("l52"),
                "hist": entry.get("hist") or [],
            }
    if loaded:
        STATIC_EOD_STATE.update({"loaded": True, "loaded_at": time.time(), "symbols": loaded, "path": snap_path, "error": None})
        log.info("Loaded %d static EOD quotes from %s", loaded, snap_path)
    return loaded


@asynccontextmanager
async def lifespan(_: FastAPI):
    loop = asyncio.get_running_loop()
    hub.restore_from_store(state_store)
    hub.restore_analytics_from_store(state_store)
    load_static_eod_snapshot(hub)
    lock_handle = _acquire_poller_lock()
    hub.is_poller_leader = lock_handle is not False
    if not hub.is_poller_leader:
        log.error(
            "Another Caveat Emptor worker process holds %s; skipping duplicate polling in PID %d. "
            "Run uvicorn with a single worker because MarketHub state is in-memory.",
            POLLER_LOCK_PATH,
            os.getpid(),
        )

    tasks: List[asyncio.Task] = [
        asyncio.create_task(run_supervised("flush", hub.flush_loop, expected_interval=max(2.0, FLUSH_INTERVAL))),
        asyncio.create_task(run_supervised("status", hub.status_loop, expected_interval=5.0)),
        asyncio.create_task(run_supervised("quote_flusher", quote_flusher_loop, expected_interval=35.0)),
    ]
    feed: Optional[FyersFeed] = None

    if hub.is_poller_leader:
        tasks.append(asyncio.create_task(refresh_official_universe()))
        tasks.append(asyncio.create_task(run_supervised("calendar", calendar_loop, expected_interval=900.0)))
        tasks.append(asyncio.create_task(run_supervised("extras", extras_loop, expected_interval=120.0)))
        tasks.append(asyncio.create_task(run_supervised("index_history", index_history_loop, expected_interval=300.0)))

        if FYERS_APP_ID and FYERS_ACCESS_TOKEN:
            hub.fyers_configured = True
            feed = FyersFeed(loop)
            tasks.append(asyncio.ensure_future(loop.run_in_executor(None, feed.load_snapshot_blocking)))
            feed.start()
        else:
            log.warning("Fyers credentials not set: using the NSE / Yahoo polling feeds.")

        poll_providers: List[Any] = [upstox, nse, yahoo]
        tasks.append(asyncio.create_task(run_supervised("poll", lambda: poll_loop(poll_providers, feed=feed), expected_interval=max(10.0, POLL_CLOSED_SECONDS), market_hours_only=True)))
        tasks.append(asyncio.create_task(run_supervised("analytics", analytics_loop, expected_interval=max(60.0, ANALYTICS_REFRESH_SECONDS))))
        tasks.append(asyncio.create_task(run_supervised("backtest", backtest_loop, expected_interval=max(120.0, ANALYTICS_REFRESH_SECONDS))))

    if API_KEY:
        log.info("API key protection is ON")
    else:
        log.warning("MARKETMIND_API_KEY is not set: anyone who can reach this server can use it. Fine on localhost; set a key before exposing it.")

    try:
        yield
    finally:
        for t in tasks:
            t.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        for ws in list(hub.clients):
            try:
                await ws.close(code=1001)
            except Exception:
                pass
            hub.clients.discard(ws)
        if feed:
            feed.stop()
        if hub.latest:
            try:
                state_store.save_quotes(dict(hub.latest))
            except Exception as exc:  # noqa: BLE001
                log.warning("Shutdown quote flush failed: %s", exc)
        if hub.analytics:
            try:
                state_store.save_analytics(dict(hub.analytics))
            except Exception as exc:  # noqa: BLE001
                log.warning("Shutdown analytics flush failed: %s", exc)
        state_store.close()
        if lock_handle and lock_handle is not True:
            try:
                fcntl.flock(lock_handle.fileno(), fcntl.LOCK_UN)
                lock_handle.close()
            except OSError:
                pass
        for closer in (nse.close, yahoo.close, history.close, news.close):
            try:
                await closer()
            except Exception:  # noqa: BLE001
                pass


_HIDE_DOCS = bool(API_KEY) or os.getenv("ENVIRONMENT", "").lower() == "production"
app = FastAPI(
    title="Caveat Emptor",
    lifespan=lifespan,
    docs_url=None if _HIDE_DOCS else "/docs",
    redoc_url=None if _HIDE_DOCS else "/redoc",
    openapi_url=None if _HIDE_DOCS else "/openapi.json",
)
app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "OPTIONS"],
    allow_headers=["X-API-Key", "Content-Type", "Accept"],
)


_response_cache: Dict[str, Tuple[float, bytes]] = {}
_http_metrics: Dict[str, Dict[str, float]] = {}


def _record_http_metric(path: str, status_code: int, elapsed_ms: float) -> None:
    bucket = path if path in ("/health", "/diagnostics", "/api/v1/backtest", "/api/v1/market/status") else (
        "/api/v1/market/lookup" if path.startswith("/api/v1/market/lookup") else (
            "/api/v1/mcp" if path.startswith("/api/v1/mcp") else "other"
        )
    )
    m = _http_metrics.get(bucket)
    if m is None:
        m = {"requests": 0.0, "errors_4xx": 0.0, "errors_5xx": 0.0, "total_ms": 0.0, "max_ms": 0.0}
        _http_metrics[bucket] = m
    m["requests"] += 1.0
    if 400 <= status_code < 500:
        m["errors_4xx"] += 1.0
    elif status_code >= 500:
        m["errors_5xx"] += 1.0
    m["total_ms"] += elapsed_ms
    if elapsed_ms > m["max_ms"]:
        m["max_ms"] = elapsed_ms


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    t0 = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    _record_http_metric(request.url.path, response.status_code, elapsed_ms)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    if (
        request.url.path.startswith("/diagnostics")
        or request.url.path.startswith("/api/v1/health")
        or request.url.path.startswith("/api/upstox/")
    ):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    log.error("Unhandled exception: %s", exc)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


def _pipeline_health_payload() -> Dict[str, Any]:
    now = time.time()
    status_data = hub.status()
    age = None if hub.last_tick_at == 0 else round(now - hub.last_tick_at, 2)
    worker_summary = {}
    for wname, winfo in hub.workers.items():
        hb = float(winfo.get("last_heartbeat_at") or 0.0)
        worker_summary[wname] = {
            "running": bool(winfo.get("running")),
            "restarts": int(winfo.get("restarts") or 0),
            "last_error": str(winfo.get("last_error") or ""),
            "heartbeat_age_seconds": None if hb == 0 else round(max(0.0, now - hb), 2),
        }
    expected_workers = ["flush", "quote_flusher", "status"] + (
        ["poll", "extras", "index_history", "analytics", "backtest", "calendar"] if hub.is_poller_leader else []
    )
    workers_running = all(worker_summary.get(w, {}).get("running", False) for w in expected_workers)
    if not workers_running or not hub.is_poller_leader:
        pipeline_status = "unhealthy"
    elif status_data["freshness"] in ("stale", "unavailable") and (now - hub.started_at > 45):
        pipeline_status = "degraded"
    elif len(hub.latest) == 0 and (now - hub.started_at <= 45):
        pipeline_status = "starting"
    else:
        pipeline_status = "healthy"

    return {
        **status_data,
        "pipeline_status": pipeline_status,
        "poller_leader": hub.is_poller_leader,
        "workers": worker_summary,
        "providers": {
            "fyers": {
                "configured": hub.fyers_configured,
                "healthy": hub.fyers_healthy(),
                "token_rejected": hub.fyers_token_rejected,
                "last_tick_age_seconds": (
                    None if hub.fyers_last_tick == 0 else round(max(0.0, now - hub.fyers_last_tick), 2)
                ),
            },
            "nse": {
                "in_cooldown": nse.in_cooldown(),
                "cooldown_remaining_seconds": nse.cooldown_remaining(),
                "last_error": nse.last_error,
                "last_success_at": nse.last_success_at,
            },
            "yahoo": {
                "in_cooldown": yahoo.in_cooldown(),
                "cooldown_remaining_seconds": yahoo.cooldown_remaining(),
                "last_error": yahoo.last_error,
                "last_success_at": yahoo.last_success_at,
            },
        },
        "universe_constituents": len(NIFTY500_TICKERS),
        "indices_with_data": sum(key in hub.latest for key in INDEX_KEY_TO_FYERS),
        "missing_indices": sorted(set(INDEX_KEY_TO_FYERS) - set(hub.latest)),
        "index_history_cached": sum(symbol in INDEX_HISTORY_CACHE for symbol in YAHOO_INDEX_SYMBOLS.values()),
        "fyers_stream_equities": sum(key.endswith(".NS") for key in FYERS_TO_KEY.values()),
        "subscribed_symbols": len(ALL_FYERS_SYMBOLS),
        "symbols_with_data": len(hub.latest),
        "symbols_with_analytics": len(hub.analytics),
        "history_last_error": history.last_error,
        "history_symbols_cached": len(history.candle_cache),
        "seconds_since_analytics_refresh": (
            None if hub.analytics_updated_at == 0 else round(now - hub.analytics_updated_at, 2)
        ),
        "backtest_ready": hub.backtest is not None,
        "news_last_error": news.last_error,
        "auth_required": bool(API_KEY),
        "extra_symbols": sorted(hub.extra),
        "clients": len(hub.clients),
        "seconds_since_last_change": age,
    }


@app.get("/health")
async def health(request: Request, response: Response) -> Dict[str, Any]:
    limiter.check(_client_id(request), "health", 180)
    payload = _pipeline_health_payload()
    if payload["pipeline_status"] == "unhealthy":
        response.status_code = 503
    return payload


@app.get("/ready")
async def readiness(request: Request, response: Response) -> Dict[str, Any]:
    """CE-019: Strict data-readiness probe with universe coverage threshold."""
    limiter.check(_client_id(request), "health", 180)
    payload = _pipeline_health_payload()
    syms = int(payload.get("symbols_with_data") or 0)
    eligible = max(1, len(NIFTY500_TICKERS))
    coverage_ratio = round(syms / eligible, 4)
    min_ratio = max(0.05, min(1.0, READY_MIN_COVERAGE_RATIO))
    required_coverage = int(eligible * min_ratio)
    is_open = bool(payload.get("marketOpen"))
    fresh_count = sum(1 for sym in NIFTY500_TICKERS if (hub.latest.get(sym) or {}).get("freshness_status") == "LIVE")
    meets_coverage = syms >= required_coverage
    data_ready = meets_coverage and (not is_open or (not payload.get("stale") and not payload.get("pollFailing")))
    if not data_ready:
        response.status_code = 503
    return {
        "ready": data_ready,
        "marketOpen": is_open,
        "pipeline_status": payload.get("pipeline_status"),
        "source": payload.get("source"),
        "freshness": payload.get("freshness"),
        "symbols_with_data": syms,
        "eligible_count": eligible,
        "required_coverage": required_coverage,
        "coverage_ratio": coverage_ratio,
        "fresh_count": fresh_count,
        "stale": payload.get("stale"),
    }


@app.get("/api/v1/market/status")
async def market_status(request: Request) -> Dict[str, Any]:
    """Detailed market-data pipeline status, freshness diagnostics, and reconciled breadth cohorts."""
    limiter.check(_client_id(request), "status", 180)
    payload = _pipeline_health_payload()
    try:
        from .data_integrity import compute_breadth_cohorts
    except ImportError:
        from data_integrity import compute_breadth_cohorts  # type: ignore
    hub.refresh_quote_freshness()
    eligible = list(NIFTY500_TICKERS)
    qmap: Dict[str, Dict[str, Any]] = {}
    for sym in eligible:
        t = hub.latest.get(sym)
        if t:
            # CE-010: pass per-symbol freshness_status, NOT global hub freshness
            qmap[sym] = {
                "ltp": t.get("ltp"),
                "change_pct": t.get("chp"),
                "source": t.get("src") or "unknown",
                "freshness": t.get("freshness_status") or "UNKNOWN",
            }
    payload["breadth_integrity"] = compute_breadth_cohorts(qmap, eligible)
    payload["analytics_restored_at"] = hub.analytics_restored_at or None
    return payload


@app.get("/api/v1/health/data")
async def data_health(request: Request) -> Dict[str, Any]:
    """Per-provider health metrics: state (ok|degraded|blocked), last success, error code, request counts, coverage."""
    limiter.check(_client_id(request), "health_data", 120)
    fyers_state = (
        "blocked"
        if hub.fyers_token_rejected
        else "ok"
        if hub.fyers_healthy()
        else "degraded"
    )
    fyers_info = {
        "state": fyers_state,
        "last_success_time": hub.fyers_last_tick or None,
        "last_error_code": "TOKEN_REJECTED" if hub.fyers_token_rejected else (None if hub.fyers_healthy() else "NOT_CONFIGURED" if not hub.fyers_configured else "DISCONNECTED"),
        "request_counts": {"total": 1 if hub.fyers_configured else 0, "failed": 1 if hub.fyers_token_rejected else 0},
        "symbols_covered": sum(1 for t in hub.latest.values() if t.get("src") == "fyers"),
    }
    upstox_state = (
        "ok"
        if upstox.configured and upstox.breaker.state != "OPEN"
        else "blocked"
        if upstox.breaker.state == "OPEN"
        else "degraded"
    )
    upstox_info = {
        "state": upstox_state,
        "last_success_time": upstox.last_success_at or None,
        "last_error_code": upstox.last_error_code or (None if upstox.configured else "NOT_CONFIGURED"),
        "request_counts": {"total": upstox.requests_total, "failed": upstox.requests_failed},
        "symbols_covered": sum(1 for t in hub.latest.values() if t.get("src") == "upstox"),
    }
    return {
        "providers": {
            "upstox": upstox_info,
            "fyers": fyers_info,
            "nse": nse.health_dict(),
            "yahoo": yahoo.health_dict(),
            "static_eod": {
                "state": "ok" if STATIC_EOD_STATE["loaded"] else "degraded",
                "last_success_time": STATIC_EOD_STATE["loaded_at"],
                "last_error_code": STATIC_EOD_STATE["error"],
                "request_counts": {"total": 1 if STATIC_EOD_STATE["path"] else 0, "failed": 1 if STATIC_EOD_STATE["error"] else 0},
                "symbols_covered": STATIC_EOD_STATE["symbols"],
            },
        },
        "market_open": is_market_open(),
        "symbols_with_data": len(hub.latest),
        "symbols_with_analytics": len(hub.analytics),
    }


@app.get("/diagnostics", dependencies=[Depends(require_key)])
async def diagnostics(request: Request) -> Dict[str, Any]:
    """Sanitized operational diagnostics: circuit breakers, quote ages, WS stats, and job health."""
    limiter.check(_client_id(request), "diagnostics", 30)
    now = time.time()
    hub.refresh_quote_freshness()
    ages = [int(t["quote_age_ms"]) for t in hub.latest.values() if t.get("quote_age_ms") is not None]
    by_freshness: Dict[str, int] = {}
    for t in hub.latest.values():
        fs = str(t.get("freshness_status") or "UNKNOWN")
        by_freshness[fs] = by_freshness.get(fs, 0) + 1

    jobs: Dict[str, Dict[str, Any]] = {}
    for jname, w in hub.workers.items():
        expected = float(w.get("expected_interval_s") or 60.0)
        hb = max(float(w.get("last_heartbeat_at") or 0.0), float(w.get("last_started_at") or 0.0))
        stuck = bool(w.get("running") and hb > 0 and (now - hb) > max(10.0, expected * 2.0))
        jobs[jname] = {**w, "is_stuck": stuck}

    return {
        "active_provider": hub.source(),
        "freshness_state": hub.freshness_state(),
        "circuit_breakers": {
            "nse": nse.breaker.state_dict(),
            "yahoo": yahoo.breaker.state_dict(),
        },
        "quotes": {
            "total": len(hub.latest),
            "by_freshness": by_freshness,
            "stale_count": by_freshness.get("STALE", 0),
            "min_age_ms": min(ages) if ages else 0,
            "max_age_ms": max(ages) if ages else 0,
            "avg_age_ms": round(sum(ages) / len(ages), 1) if ages else 0.0,
        },
        "websocket": {
            "connected_clients": len(hub.clients),
            "seq": hub.seq,
            "reconnects": hub.ws_reconnects,
            "disconnects": hub.ws_disconnects,
        },
        "fyers_recovery": hub.fyers_recovery,
        "jobs": jobs,
        "http_metrics": {
            k: {
                "requests": int(v["requests"]),
                "errors_4xx": int(v["errors_4xx"]),
                "errors_5xx": int(v["errors_5xx"]),
                "avg_ms": round(v["total_ms"] / v["requests"], 2) if v["requests"] else 0.0,
                "max_ms": round(v["max_ms"], 2),
            }
            for k, v in _http_metrics.items()
        },
        "providers": {
            "upstox": upstox.stats(),
        },
    }


@app.get("/api/upstox/status")
async def upstox_status() -> Dict[str, Any]:
    return {
        "configured": bool(UPSTOX_API_KEY and UPSTOX_API_SECRET),
        "authenticated": upstox.configured,
        "redirect_uri": UPSTOX_REDIRECT_URI,
        "stats": upstox.stats(),
    }


def _require_operator(request: Request) -> None:
    """CE-007: Independent fail-closed operator guard for broker OAuth routes.

    Never shares public/client MARKETMIND_API_KEY and refuses requests when OPERATOR_API_KEY is unset.
    """
    if not OPERATOR_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="Operator authentication is not configured (set OPERATOR_API_KEY).",
        )
    auth_hdr = request.headers.get("authorization", "")
    bearer = auth_hdr[7:].strip() if auth_hdr.lower().startswith("bearer ") else ""
    op_key = request.headers.get("x-operator-key", "").strip() or bearer
    if not op_key or not hmac.compare_digest(op_key, OPERATOR_API_KEY):
        raise HTTPException(status_code=403, detail="Operator authorization required for broker OAuth administration.")


def _issue_oauth_state() -> str:
    now = time.time()
    expired = [k for k, exp in _upstox_oauth_states.items() if exp < now]
    for k in expired:
        _upstox_oauth_states.pop(k, None)
    state = secrets.token_urlsafe(32)
    _upstox_oauth_states[state] = now + 600.0
    return state


def _consume_oauth_state(state: str) -> bool:
    if not state:
        return False
    exp = _upstox_oauth_states.pop(state, None)
    return exp is not None and exp >= time.time()


@app.get("/api/upstox/login")
async def upstox_login(request: Request) -> Response:
    _require_operator(request)
    if not UPSTOX_API_KEY:
        return HTMLResponse(
            "<body style='background:#070b12;color:#eef4fa;font-family:system-ui;padding:40px'>"
            "<h2>Upstox API key not configured</h2>"
            "<p>Set <code>UPSTOX_API_KEY</code> and <code>UPSTOX_API_SECRET</code> in your environment.</p></body>",
            status_code=503,
        )
    state = _issue_oauth_state()
    params = urlencode({
        "response_type": "code",
        "client_id": UPSTOX_API_KEY,
        "redirect_uri": UPSTOX_REDIRECT_URI,
        "state": state,
    })
    resp = RedirectResponse(f"https://api.upstox.com/v2/login/authorization/dialog?{params}")
    resp.set_cookie(
        key="ce_upstox_state",
        value=state,
        max_age=600,
        httponly=True,
        secure=UPSTOX_REDIRECT_URI.startswith("https://"),
        samesite="lax",
    )
    return resp


@app.get("/api/upstox/callback")
async def upstox_callback(request: Request, code: str = "", error: str = "", state: str = "") -> HTMLResponse:
    expected_state = request.cookies.get("ce_upstox_state", "")
    if error or not code:
        _consume_oauth_state(state)
        msg = html.escape((error or "Missing authorization code from Upstox.")[:240])
        resp = HTMLResponse(
            f"<body style='background:#070b12;color:#ff8ea1;font-family:system-ui;padding:40px'>"
            f"<h2>Upstox login failed</h2><p>{msg}</p></body>",
            status_code=400,
        )
        resp.delete_cookie("ce_upstox_state")
        return resp
    if not expected_state or not state or not hmac.compare_digest(expected_state, state) or not _consume_oauth_state(state):
        resp = HTMLResponse(
            "<body style='background:#070b12;color:#ff8ea1;font-family:system-ui;padding:40px'>"
            "<h2>Invalid OAuth state</h2><p>Session mismatch, replayed, or expired login request. Please retry from /api/upstox/login.</p></body>",
            status_code=403,
        )
        resp.delete_cookie("ce_upstox_state")
        return resp
    if not (UPSTOX_API_KEY and UPSTOX_API_SECRET):
        return HTMLResponse(
            "<body style='background:#070b12;color:#ff8ea1;font-family:system-ui;padding:40px'>"
            "<h2>Upstox credentials missing</h2><p>Set UPSTOX_API_KEY and UPSTOX_API_SECRET on Render.</p></body>",
            status_code=503,
        )
    import httpx
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                "https://api.upstox.com/v2/login/authorization/token",
                headers={"Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded"},
                data={
                    "code": code,
                    "client_id": UPSTOX_API_KEY,
                    "client_secret": UPSTOX_API_SECRET,
                    "redirect_uri": UPSTOX_REDIRECT_URI,
                    "grant_type": "authorization_code",
                },
            )
        if resp.status_code != 200:
            log.warning("Upstox token exchange failed: HTTP %s", resp.status_code)
            return HTMLResponse(
                f"<body style='background:#070b12;color:#ff8ea1;font-family:system-ui;padding:40px'>"
                f"<h2>Upstox token exchange failed (HTTP {resp.status_code})</h2>"
                f"<p>Verify your API Key, API Secret, and Redirect URL match the Upstox Developer Portal.</p></body>",
                status_code=502,
            )
        payload = resp.json()
        access_token = str(payload.get("access_token") or "").strip()
        if not access_token:
            return HTMLResponse(
                "<body style='background:#070b12;color:#ff8ea1;font-family:system-ui;padding:40px'>"
                "<h2>No access token returned by Upstox</h2></body>",
                status_code=502,
            )
        upstox.set_access_token(access_token)
        log.info("Upstox OAuth token updated successfully; live quote polling armed.")
        ok_resp = HTMLResponse(
            "<body style='background:#070b12;color:#eef4fa;font-family:system-ui;padding:48px;text-align:center'>"
            "<h2 style='color:#3ddc97'>✓ Upstox connected</h2>"
            "<p>Live NIFTY 500 quote polling is now armed for today's session.</p>"
            "<p><a href='https://caveat-emptor-nse.vercel.app/desk' style='color:#2dd4ff'>Return to Caveat Emptor →</a></p>"
            "</body>"
        )
        ok_resp.delete_cookie("ce_upstox_state")
        return ok_resp
    except Exception as exc:
        log.warning("Upstox OAuth callback error: %s", exc)
        return HTMLResponse(
            "<body style='background:#070b12;color:#ff8ea1;font-family:system-ui;padding:40px'>"
            "<h2>Upstox connection error</h2><p>Could not complete token exchange. Check backend logs.</p></body>",
            status_code=502,
        )


@app.get("/api/v1/backtest", dependencies=[Depends(require_key)])
async def get_backtest(request: Request) -> Response:
    limiter.check(_client_id(request), "backtest", 20)
    if hub.backtest is None:
        raise HTTPException(status_code=503, detail="The backtest is still waiting for price history to load. Try again in a few minutes.")
    now = time.time()
    cached = _response_cache.get("backtest")
    if cached and now - cached[0] < 30.0:
        return Response(content=cached[1], media_type="application/json", headers={"X-Cache": "HIT"})
    body = json.dumps(hub.backtest, separators=(",", ":")).encode("utf-8")
    _response_cache["backtest"] = (now, body)
    return Response(content=body, media_type="application/json", headers={"X-Cache": "MISS"})


# --------------------------------------------------------------------------- #
# Read-only MCP tool manifest & runner (AI-agent discovery, zero auth leak)
# --------------------------------------------------------------------------- #

_MCP_TOOLS = [
    {
        "name": "get_market_breadth",
        "description": "Current NIFTY 500 advance/decline breadth, index closes, and quote freshness.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "get_top_movers",
        "description": "Top NIFTY 500 session gainers or losers with source and IST timestamp.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "side": {"type": "string", "enum": ["gainers", "losers"], "default": "gainers"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 25, "default": 10},
            },
        },
    },
    {
        "name": "get_stock_analytics",
        "description": "Quote + technical indicators (RSI, SMA20/50, ATR, rs63, er10, Risk Tier, 1D VaR95) for an NSE ticker.",
        "inputSchema": {
            "type": "object",
            "required": ["symbol"],
            "properties": {"symbol": {"type": "string"}},
        },
    },
    {
        "name": "get_backtest_summary",
        "description": "Summary of Caveat Emptor's look-ahead-free walk-forward backtest net of Indian statutory costs.",
        "inputSchema": {"type": "object", "properties": {}},
    },
]


@app.get("/api/v1/mcp/tools")
async def mcp_tools(request: Request) -> Dict[str, Any]:
    limiter.check(_client_id(request), "mcp", 60)
    return {"name": "caveat-emptor-mcp", "version": "1.0.0", "readOnly": True, "tools": _MCP_TOOLS}


@app.post("/api/v1/mcp/call")
async def mcp_call(request: Request) -> Dict[str, Any]:
    limiter.check(_client_id(request), "mcp", 40)
    try:
        payload = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON request body.")
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="JSON body must be an object.")
    tool_name = str(payload.get("name") or "").strip()
    args = payload.get("arguments") if isinstance(payload.get("arguments"), dict) else {}

    if tool_name == "get_market_breadth":
        # CE-008 / CE-040: reuse canonical NIFTY 500 breadth cohorts (never .NS suffix filtering)
        try:
            from .data_integrity import compute_breadth_cohorts
        except ImportError:
            from data_integrity import compute_breadth_cohorts  # type: ignore
        eligible = list(NIFTY500_TICKERS)
        qmap: Dict[str, Dict[str, Any]] = {}
        for sym in eligible:
            t = hub.latest.get(sym)
            if t:
                qmap[sym] = {
                    "ltp": t.get("ltp"),
                    "change_pct": t.get("chp"),
                    "source": t.get("src") or "unknown",
                    "freshness": t.get("freshness_status") or "UNKNOWN",
                }
        cohorts = compute_breadth_cohorts(qmap, eligible)
        adv = cohorts["advancing"]
        dec = cohorts["declining"]
        return {
            "source": hub.source(),
            "freshness": hub.freshness_state(),
            **cohorts,
            "total": cohorts["eligible_count"],
            "adRatio": round(adv / dec, 2) if dec > 0 else None,
            "disclaimer": "Educational data only, not investment advice.",
        }
    if tool_name == "get_top_movers":
        # CE-008 / CE-040: canonical NIFTY 500 membership + per-symbol freshness metadata
        side = "losers" if args.get("side") == "losers" else "gainers"
        lim = max(1, min(25, int(args.get("limit") or 10)))
        eligible_set = set(NIFTY500_TICKERS)
        eqs = [
            {
                "symbol": k.removesuffix(".NS"),
                "ltp": t.get("ltp"),
                "changePct": t.get("chp"),
                "src": t.get("src"),
                "ts": t.get("t"),
                "exchange_timestamp": t.get("exchange_timestamp"),
                "freshness_status": t.get("freshness_status") or "UNKNOWN",
            }
            for k, t in hub.latest.items()
            if k in eligible_set and t.get("ltp", 0) > 0 and t.get("chp") is not None
        ]
        eqs.sort(key=lambda x: float(x["changePct"] or 0), reverse=(side == "gainers"))
        return {"side": side, "eligible_count": len(eligible_set), "items": eqs[:lim], "disclaimer": "Educational data only, not investment advice."}
    if tool_name == "get_stock_analytics":
        raw = str(args.get("symbol") or "").strip().upper().removesuffix(".NS")
        if not SYMBOL_RE.match(raw):
            raise HTTPException(status_code=400, detail="Invalid NSE ticker.")
        key = f"{raw}.NS"
        tick = hub.latest.get(key)
        ana = hub.analytics.get(key)
        if not tick and not ana:
            raise HTTPException(status_code=404, detail=f"No cached data for {raw}.")
        return {
            "symbol": raw,
            "quote": tick,
            "analytics": {k: v for k, v in (ana or {}).items() if k != "hist"},
            "disclaimer": "Educational data only, not investment advice.",
        }
    if tool_name == "get_backtest_summary":
        if hub.backtest is None:
            raise HTTPException(status_code=503, detail="Backtest still loading.")
        trades_info = hub.backtest.get("trades") or {}
        # CE-040: read cost_breakdown from trades (matches run_backtest schema)
        return {
            "stocks": hub.backtest.get("stocks"),
            "methodology": trades_info.get("methodology"),
            "execution_model": hub.backtest.get("execution_model"),
            "verdict_text": hub.backtest.get("verdict_text"),
            "cost_breakdown": trades_info.get("cost_breakdown") or hub.backtest.get("cost_breakdown"),
            "caveats": hub.backtest.get("caveats"),
        }
    raise HTTPException(status_code=404, detail=f"Unknown tool: {tool_name}")


@app.get("/api/v1/market/news/{symbol}", dependencies=[Depends(require_key)])
async def get_news(symbol: str, request: Request, name: str = "") -> Dict[str, Any]:
    limiter.check(_client_id(request), "news", 30)
    sym = symbol.strip().upper()
    if sym.endswith(".NS"):
        sym = sym[:-3]
    if not SYMBOL_RE.match(sym):
        raise HTTPException(status_code=400, detail="Use an NSE ticker such as ZENSARTECH or M&M.")
    items = await news.headlines(sym, name[:80])
    return {"symbol": f"{sym}.NS", "items": items, "error": news.last_error}


_lookup_inflight: Dict[str, asyncio.Task[Dict[str, Any]]] = {}


async def _resolve_lookup(key: str, sym: str) -> Dict[str, Any]:
    tick = hub.latest.get(key) if key in ALL_KEYS else None
    name = sym
    if tick is None:
        tick = await fetch_extra_tick(key)
    if tick is None:
        raise HTTPException(status_code=404, detail=f"No quote was returned for {sym} on NSE.")
    name = str(tick.pop("name", name))

    if key not in ALL_KEYS:
        hub.extra.add(key)
        KEY_TO_YAHOO.setdefault(key, key)
    hub.ingest(tick)

    ana = hub.analytics.get(key)
    if ana is None:
        try:
            ana = await asyncio.wait_for(
                history.analytics_for(
                    KEY_TO_YAHOO.get(key, key),
                    sym,
                    STOCK_HISTORY_SERIES.get(key, "EQ"),
                ),
                timeout=25,
            )
        except Exception as exc:  # noqa: BLE001
            log.info("analytics for %s unavailable: %s", key, str(exc)[:80])
            ana = None
        if ana:
            hub.analytics[key] = ana
            await hub.broadcast({"type": "analytics", "data": {key: ana}})
    return {"key": key, "name": name, "tick": tick, "analytics": ana}


@app.get("/api/v1/market/lookup/{symbol}", dependencies=[Depends(require_key)])
async def lookup(symbol: str, request: Request) -> Dict[str, Any]:
    """Live quote + analytics for any NSE symbol with concurrent request deduplication."""
    limiter.check(_client_id(request), "lookup", 40)
    sym = symbol.strip().upper()
    if sym.endswith(".NS"):
        sym = sym[:-3]
    if not SYMBOL_RE.match(sym):
        raise HTTPException(status_code=400, detail="Use an NSE ticker such as ZENSARTECH or M&M.")
    key = f"{sym}.NS"
    if key not in ALL_KEYS and len(hub.extra) >= MAX_EXTRA and key not in hub.extra:
        raise HTTPException(status_code=429, detail=f"At most {MAX_EXTRA} extra symbols can be tracked.")

    task = _lookup_inflight.get(key)
    if task is None or task.done():
        task = asyncio.create_task(_resolve_lookup(key, sym))
        _lookup_inflight[key] = task
        task.add_done_callback(lambda _t, k=key: _lookup_inflight.pop(k, None))
    return await asyncio.shield(task)


MAX_WS_PER_IP = max(1, int(os.environ.get("MAX_WS_PER_IP", "5")))
_ws_ip_active: Dict[str, int] = {}
_ws_ip_handshakes: Dict[str, List[float]] = {}


@app.websocket("/ws/market")
async def market_socket(ws: WebSocket) -> None:
    if API_KEY and not hmac.compare_digest(ws.query_params.get("key", "").encode(), API_KEY.encode()):
        await ws.close(code=1008)
        return
    client_ip = ws.client.host if ws.client else "unknown"
    now_hs = time.time()
    recent_hs = [t for t in _ws_ip_handshakes.get(client_ip, []) if now_hs - t < 60.0]
    if len(recent_hs) >= 15:
        await ws.close(code=1008)
        return
    recent_hs.append(now_hs)
    _ws_ip_handshakes[client_ip] = recent_hs
    if _ws_ip_active.get(client_ip, 0) >= MAX_WS_PER_IP:
        await ws.close(code=1013)
        return
    if len(hub.clients) >= MAX_CLIENTS:
        await ws.close(code=1013)
        return
    await ws.accept()
    _ws_ip_active[client_ip] = _ws_ip_active.get(client_ip, 0) + 1
    hub.clients.add(ws)
    missed_pongs = 0
    ws_closed = False

    async def _server_heartbeat() -> None:
        nonlocal missed_pongs, ws_closed
        while not ws_closed:
            await asyncio.sleep(25.0)
            if ws_closed:
                return
            if missed_pongs >= 2:
                log.info("WS client missed 2 pongs; closing connection")
                try:
                    await ws.close(code=1001)
                except Exception:
                    pass
                return
            missed_pongs += 1
            try:
                await asyncio.wait_for(
                    ws.send_text(json.dumps({"type": "ping", "seq": hub.seq}, separators=(",", ":"))),
                    timeout=2.0,
                )
            except Exception:
                return

    hb_task = asyncio.create_task(_server_heartbeat())
    try:
        await asyncio.wait_for(ws.send_text(json.dumps({"type": "hello", "seq": hub.seq, **hub.status()})), timeout=2.0)
        await asyncio.wait_for(ws.send_text(json.dumps({"type": "universe", "data": UNIVERSE_METADATA}, separators=(",", ":"))), timeout=2.0)
        if hub.latest:
            hub.refresh_quote_freshness()
            await asyncio.wait_for(ws.send_text(json.dumps({"type": "snapshot", "seq": hub.seq, "data": hub.latest}, separators=(",", ":"))), timeout=2.0)
        if hub.analytics:
            await asyncio.wait_for(ws.send_text(json.dumps({"type": "analytics", "data": hub.analytics}, separators=(",", ":"))), timeout=2.0)
        ws_msg_times: List[float] = []
        while True:
            raw = await ws.receive_text()
            if len(raw) > 16_384:
                await ws.close(code=1009)
                return
            now_ws = time.time()
            ws_msg_times = [t for t in ws_msg_times if now_ws - t < 10.0]
            if len(ws_msg_times) >= 40:
                await ws.close(code=1008)
                return
            ws_msg_times.append(now_ws)
            missed_pongs = 0
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                continue
            if not isinstance(msg, dict):
                continue
            action = msg.get("action")
            if action == "pong":
                continue
            if action == "ping":
                await ws.send_text('{"type":"pong"}')
            elif action == "resync":
                hub.ws_reconnects += 1
                hub.refresh_quote_freshness()
                req_syms = msg.get("symbols")
                if isinstance(req_syms, list) and req_syms:
                    wanted = {str(s).upper()[:24] for s in req_syms[:600] if isinstance(s, str) and len(s) <= 24}
                    snap = {k: v for k, v in hub.latest.items() if k in wanted}
                else:
                    snap = hub.latest
                await ws.send_text(json.dumps({"type": "snapshot", "seq": hub.seq, "data": snap}, separators=(",", ":")))
            elif action == "track" and isinstance(msg.get("symbols"), list):
                for s in msg["symbols"][:MAX_EXTRA]:
                    key = str(s).upper()
                    base = key[:-3] if key.endswith(".NS") else key
                    if SYMBOL_RE.match(base) and f"{base}.NS" not in ALL_KEYS and len(hub.extra) < MAX_EXTRA:
                        hub.extra.add(f"{base}.NS")
                        KEY_TO_YAHOO.setdefault(f"{base}.NS", f"{base}.NS")
    except WebSocketDisconnect:
        pass
    except Exception as exc:  # noqa: BLE001
        log.debug("client socket closed: %s", exc)
    finally:
        ws_closed = True
        hb_task.cancel()
        hub.ws_disconnects += 1
        hub.clients.discard(ws)
        remaining = _ws_ip_active.get(client_ip, 1) - 1
        if remaining <= 0:
            _ws_ip_active.pop(client_ip, None)
        else:
            _ws_ip_active[client_ip] = remaining