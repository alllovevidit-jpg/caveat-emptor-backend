"""
Lightweight SQLite WAL state store for Caveat Emptor ($0/month infrastructure).

Stores:
  - Latest quote snapshots for warm restarts (marked STALE/MARKET_CLOSED on boot until fresh ticks arrive)
  - Validated historical OHLCV candles keyed idempotently on (symbol, exchange, timeframe, candle_timestamp)
"""

from __future__ import annotations

import json
import logging
import math
import os
import sqlite3
import threading
import time
from typing import Any, Dict, List, Optional, Sequence, Tuple

log = logging.getLogger("marketmind.store")


class StateStore:
    def __init__(self, db_path: Optional[str] = None) -> None:
        self.db_path = db_path or os.getenv("SIGNALDESK_DB_PATH", "/tmp/signaldesk_state.db")
        self._lock = threading.Lock()
        self._conn: Optional[sqlite3.Connection] = None
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        if self._conn is None:
            parent = os.path.dirname(os.path.abspath(self.db_path))
            if parent and not os.path.exists(parent):
                os.makedirs(parent, exist_ok=True)
            conn = sqlite3.connect(self.db_path, check_same_thread=False, timeout=10.0)
            conn.execute("PRAGMA journal_mode=WAL;")
            conn.execute("PRAGMA synchronous=NORMAL;")
            conn.execute("PRAGMA temp_store=MEMORY;")
            conn.execute("PRAGMA busy_timeout=5000;")
            self._conn = conn
        return self._conn

    def _init_db(self) -> None:
        with self._lock:
            try:
                conn = self._connect()
                conn.executescript(
                    """
                    CREATE TABLE IF NOT EXISTS quote_snapshots (
                        symbol TEXT PRIMARY KEY,
                        payload TEXT NOT NULL,
                        updated_at REAL NOT NULL
                    );
                    CREATE TABLE IF NOT EXISTS ohlcv_candles_v2 (
                        symbol TEXT NOT NULL,
                        exchange TEXT NOT NULL DEFAULT 'NSE',
                        timeframe TEXT NOT NULL DEFAULT '1d',
                        candle_timestamp REAL NOT NULL,
                        open REAL NOT NULL,
                        high REAL NOT NULL,
                        low REAL NOT NULL,
                        close REAL NOT NULL,
                        volume REAL NOT NULL DEFAULT 0,
                        is_complete INTEGER NOT NULL DEFAULT 1,
                        PRIMARY KEY (symbol, exchange, timeframe, candle_timestamp)
                    );
                    CREATE INDEX IF NOT EXISTS idx_ohlcv_v2_lookup
                        ON ohlcv_candles_v2 (symbol, exchange, timeframe, candle_timestamp DESC);
                    CREATE TABLE IF NOT EXISTS analytics_snapshots (
                        symbol TEXT PRIMARY KEY,
                        payload TEXT NOT NULL,
                        updated_at REAL NOT NULL
                    );
                    """
                )
                conn.commit()
            except sqlite3.Error as exc:
                log.warning("StateStore init error: %s", exc)

    def save_quotes(self, quotes: Dict[str, Dict[str, Any]]) -> int:
        if not quotes:
            return 0
        now = time.time()
        rows = [
            (str(sym), json.dumps(tick, separators=(",", ":")), now)
            for sym, tick in quotes.items()
            if isinstance(tick, dict) and tick.get("ltp")
        ]
        if not rows:
            return 0
        with self._lock:
            try:
                conn = self._connect()
                conn.executemany(
                    """
                    INSERT INTO quote_snapshots (symbol, payload, updated_at)
                    VALUES (?, ?, ?)
                    ON CONFLICT(symbol) DO UPDATE SET
                        payload = excluded.payload,
                        updated_at = excluded.updated_at
                    """,
                    rows,
                )
                conn.commit()
                return len(rows)
            except sqlite3.Error as exc:
                log.warning("StateStore save_quotes failed: %s", exc)
                return 0

    def load_quotes(self) -> Dict[str, Dict[str, Any]]:
        out: Dict[str, Dict[str, Any]] = {}
        with self._lock:
            try:
                conn = self._connect()
                cur = conn.execute("SELECT symbol, payload FROM quote_snapshots")
                rows = cur.fetchall()
            except sqlite3.Error as exc:
                log.warning("StateStore load_quotes failed: %s", exc)
                return {}
        for sym, raw in rows:
            try:
                tick = json.loads(raw)
                if isinstance(tick, dict) and float(tick.get("ltp") or 0) > 0:
                    out[str(sym)] = tick
            except (ValueError, TypeError):
                continue
        return out

    def save_analytics(self, analytics: Dict[str, Dict[str, Any]]) -> int:
        if not analytics:
            return 0
        now = time.time()
        rows = [
            (str(sym), json.dumps(item, separators=(",", ":")), now)
            for sym, item in analytics.items()
            if isinstance(item, dict)
        ]
        if not rows:
            return 0
        with self._lock:
            try:
                conn = self._connect()
                conn.executemany(
                    """
                    INSERT INTO analytics_snapshots (symbol, payload, updated_at)
                    VALUES (?, ?, ?)
                    ON CONFLICT(symbol) DO UPDATE SET
                        payload = excluded.payload,
                        updated_at = excluded.updated_at
                    """,
                    rows,
                )
                conn.commit()
                return len(rows)
            except sqlite3.Error as exc:
                log.warning("StateStore save_analytics failed: %s", exc)
                return 0

    def load_analytics(self) -> Dict[str, Dict[str, Any]]:
        out: Dict[str, Dict[str, Any]] = {}
        with self._lock:
            try:
                conn = self._connect()
                cur = conn.execute("SELECT symbol, payload FROM analytics_snapshots")
                rows = cur.fetchall()
            except sqlite3.Error as exc:
                log.warning("StateStore load_analytics failed: %s", exc)
                return {}
        for sym, raw in rows:
            try:
                item = json.loads(raw)
                if isinstance(item, dict):
                    out[str(sym)] = item
            except (ValueError, TypeError):
                continue
        return out

    @staticmethod
    def validate_candle(
        ts: float,
        o: float,
        h: float,
        l: float,
        c: float,
        v: float,
    ) -> bool:
        vals = (ts, o, h, l, c, v)
        if not all(math.isfinite(x) for x in vals):
            return False
        if ts <= 0 or o <= 0 or h <= 0 or l <= 0 or c <= 0 or v < 0:
            return False
        if h < max(o, c) or l > min(o, c) or h < l:
            return False
        return True

    def upsert_candles(
        self,
        symbol: str,
        timeframe: str = "1d",
        candles: Sequence[Tuple[float, float, float, float, float, float, bool]] = (),
        *,
        exchange: str = "NSE",
    ) -> int:
        """
        Idempotently upsert OHLCV candles: (ts, open, high, low, close, volume, is_complete).
        Deduplicated on (symbol, exchange, timeframe, candle_timestamp).
        """
        valid_rows: List[Tuple[str, str, str, float, float, float, float, float, float, int]] = []
        for ts, o, h, l, c, v, complete in candles:
            if not self.validate_candle(ts, o, h, l, c, v):
                continue
            valid_rows.append((
                symbol,
                exchange,
                timeframe,
                float(ts),
                float(o),
                float(h),
                float(l),
                float(c),
                float(v),
                1 if complete else 0,
            ))
        if not valid_rows:
            return 0
        with self._lock:
            try:
                conn = self._connect()
                conn.executemany(
                    """
                    INSERT INTO ohlcv_candles_v2 (
                        symbol, exchange, timeframe, candle_timestamp, open, high, low, close, volume, is_complete
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(symbol, exchange, timeframe, candle_timestamp) DO UPDATE SET
                        open = excluded.open,
                        high = excluded.high,
                        low = excluded.low,
                        close = excluded.close,
                        volume = excluded.volume,
                        is_complete = excluded.is_complete
                    """,
                    valid_rows,
                )
                conn.commit()
                return len(valid_rows)
            except sqlite3.Error as exc:
                log.warning("StateStore upsert_candles failed for %s: %s", symbol, exc)
                return 0

    def load_candles(
        self,
        symbol: str,
        timeframe: str = "1d",
        limit: int = 400,
        *,
        exchange: str = "NSE",
        include_incomplete: bool = False,
    ) -> List[Dict[str, Any]]:
        with self._lock:
            try:
                conn = self._connect()
                clause = "" if include_incomplete else "AND is_complete = 1"
                cur = conn.execute(
                    f"""
                    SELECT candle_timestamp, open, high, low, close, volume, is_complete
                    FROM ohlcv_candles_v2
                    WHERE symbol = ? AND exchange = ? AND timeframe = ? {clause}
                    ORDER BY candle_timestamp DESC
                    LIMIT ?
                    """,
                    (symbol, exchange, timeframe, max(1, int(limit))),
                )
                rows = cur.fetchall()
            except sqlite3.Error as exc:
                log.warning("StateStore load_candles failed for %s: %s", symbol, exc)
                return []
        rows.reverse()
        return [
            {
                "ts": r[0],
                "open": r[1],
                "high": r[2],
                "low": r[3],
                "close": r[4],
                "volume": r[5],
                "is_complete": bool(r[6]),
            }
            for r in rows
        ]

    def load_analytics_with_timestamps(self) -> Tuple[Dict[str, Dict[str, Any]], Optional[float]]:
        """CE-041: Load persisted analytics AND the oldest persisted updated_at timestamp."""
        with self._lock:
            try:
                conn = self._connect()
                cur = conn.execute("SELECT symbol, payload, updated_at FROM analytics_snapshots")
                rows = cur.fetchall()
            except sqlite3.Error as exc:
                log.warning("StateStore load_analytics_with_timestamps failed: %s", exc)
                return {}, None
        out: Dict[str, Dict[str, Any]] = {}
        oldest_ts: Optional[float] = None
        for sym, payload, updated_at in rows:
            try:
                item = json.loads(payload)
                if isinstance(item, dict):
                    out[str(sym)] = item
                    if isinstance(updated_at, (int, float)) and updated_at > 0:
                        ts_f = float(updated_at)
                        oldest_ts = ts_f if oldest_ts is None else min(oldest_ts, ts_f)
            except (ValueError, TypeError):
                continue
        return out, oldest_ts

    def prune_and_checkpoint(self, retention_days: int = 400) -> int:
        """AR-006: Prune old candles and run passive WAL checkpoint to bound SQLite disk growth."""
        cutoff = time.time() - max(30, int(retention_days)) * 86400.0
        with self._lock:
            try:
                conn = self._connect()
                cur = conn.execute(
                    "DELETE FROM ohlcv_candles_v2 WHERE candle_timestamp < ?",
                    (cutoff,),
                )
                deleted = int(cur.rowcount or 0)
                conn.commit()
                conn.execute("PRAGMA wal_checkpoint(PASSIVE);")
                return deleted
            except sqlite3.Error as exc:
                log.warning("StateStore prune_and_checkpoint failed: %s", exc)
                return 0

    def close(self) -> None:
        with self._lock:
            if self._conn is not None:
                try:
                    self._conn.close()
                except sqlite3.Error:
                    pass
                self._conn = None
