#!/usr/bin/env python3
"""
Fetch official NSE end-of-day CM bhavcopy and index close reports from
nsearchives.nseindia.com and emit static JSON under frontend/public/data/.

Rate limit: strictly <= 3 requests/second (0.35s minimum spacing).
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import math
import os
import sys
import time
import zipfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import httpx

IST = timezone(timedelta(hours=5, minutes=30))
ROOT = Path(__file__).resolve().parents[1]
DEFAULT_UNIVERSE = ROOT / "backend" / "app" / "nifty500_universe.csv"
DEFAULT_OUT_DIR = ROOT / "frontend" / "public" / "data"

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 CaveatEmptor-EOD/1.0"
)
MIN_REQUEST_INTERVAL = 0.35  # <= 2.86 req/s (strictly <= 3 req/s)
MAX_SESSIONS = 250

INDEX_NAME_MAP: Dict[str, str] = {
    "Nifty 50": "NIFTY50",
    "Nifty Bank": "BANKNIFTY",
    "Nifty Financial Services": "FINNIFTY",
    "Nifty Midcap Select": "MIDCPNIFTY",
    "Nifty IT": "NIFTYIT",
    "India VIX": "INDIAVIX",
    "Nifty 500": "NIFTY500",
}

ETF_SYMBOLS: Tuple[str, ...] = ("NIFTYBEES", "BANKBEES", "GOLDBEES", "SILVERBEES", "JUNIORBEES")


def _f(value: Any, default: float = 0.0) -> float:
    if value is None:
        return default
    text = str(value).replace(",", "").strip()
    if text in ("", "-", "--", "NA", "N/A"):
        return default
    try:
        v = float(text)
        return v if math.isfinite(v) else default
    except ValueError:
        return default


def load_universe_symbols(csv_path: Path = DEFAULT_UNIVERSE) -> List[str]:
    symbols: List[str] = []
    with csv_path.open("r", encoding="utf-8", newline="") as fh:
        for row in csv.DictReader(fh):
            sym = (row.get("Symbol") or "").strip().upper()
            if sym:
                symbols.append(sym)
    for etf in ETF_SYMBOLS:
        if etf not in symbols:
            symbols.append(etf)
    return symbols


def parse_bhavcopy_csv(text: str, wanted_symbols: set[str]) -> Dict[str, List[Any]]:
    """Parse UDiFF CM bhavcopy CSV filtered to wanted symbols and series EQ."""
    out: Dict[str, List[Any]] = {}
    reader = csv.DictReader(io.StringIO(text))
    for row in reader:
        sym = (row.get("TckrSymb") or "").strip().upper()
        series = (row.get("SctySrs") or "").strip().upper()
        if series != "EQ" or sym not in wanted_symbols:
            continue
        trade_dt = (row.get("TradDt") or "").strip()
        close = _f(row.get("ClsPric"))
        if not trade_dt or close <= 0:
            continue
        op = _f(row.get("OpnPric")) or close
        hi = _f(row.get("HghPric")) or close
        lo = _f(row.get("LwPric")) or close
        prev = _f(row.get("PrvsClsgPric")) or close
        vol = int(max(0.0, _f(row.get("TtlTradgVol"))))
        out[sym] = [trade_dt, round(op, 2), round(hi, 2), round(lo, 2), round(close, 2), vol, round(prev, 2)]
    return out


def parse_fo_bhavcopy_csv(text: str) -> Dict[str, Any]:
    """Parse NSE F&O UDiFF bhavcopy for NIFTY and BANKNIFTY option OI & PCR."""
    agg: Dict[str, Dict[str, Any]] = {
        "NIFTY": {"callOi": 0, "putOi": 0, "callChg": 0, "putChg": 0, "ceStrikes": {}, "peStrikes": {}},
        "BANKNIFTY": {"callOi": 0, "putOi": 0, "callChg": 0, "putChg": 0, "ceStrikes": {}, "peStrikes": {}},
    }
    reader = csv.DictReader(io.StringIO(text))
    for row in reader:
        sym = (row.get("TckrSymb") or "").strip().upper()
        opt = (row.get("OptnTp") or "").strip().upper()
        if sym not in agg or opt not in ("CE", "PE"):
            continue
        strike = _f(row.get("StrkPric"))
        oi = int(max(0.0, _f(row.get("OpnIntrst"))))
        chg = int(_f(row.get("ChngInOpnIntrst")))
        bucket = agg[sym]
        if opt == "CE":
            bucket["callOi"] += oi
            bucket["callChg"] += chg
            if strike > 0:
                bucket["ceStrikes"][strike] = bucket["ceStrikes"].get(strike, 0) + oi
        else:
            bucket["putOi"] += oi
            bucket["putChg"] += chg
            if strike > 0:
                bucket["peStrikes"][strike] = bucket["peStrikes"].get(strike, 0) + oi
    out: Dict[str, Any] = {}
    for sym, b in agg.items():
        if b["callOi"] <= 0 and b["putOi"] <= 0:
            continue
        pcr = round(b["putOi"] / b["callOi"], 2) if b["callOi"] > 0 else None
        top_calls = sorted(b["ceStrikes"].items(), key=lambda kv: kv[1], reverse=True)[:3]
        top_puts = sorted(b["peStrikes"].items(), key=lambda kv: kv[1], reverse=True)[:3]
        out[sym] = {
            "callOi": b["callOi"],
            "putOi": b["putOi"],
            "callOiChange": b["callChg"],
            "putOiChange": b["putChg"],
            "pcr": pcr,
            "topCallStrikes": [{"strike": k, "oi": v} for k, v in top_calls],
            "topPutStrikes": [{"strike": k, "oi": v} for k, v in top_puts],
        }
    return out


def parse_bhavcopy_zip(content: bytes, wanted_symbols: set[str]) -> Dict[str, List[Any]]:
    with zipfile.ZipFile(io.BytesIO(content)) as zf:
        csv_names = [n for n in zf.namelist() if n.lower().endswith(".csv")]
        if not csv_names:
            return {}
        text = zf.read(csv_names[0]).decode("utf-8", errors="replace")
        return parse_bhavcopy_csv(text, wanted_symbols)


def parse_index_close_csv(text: str, trade_date_iso: str) -> Dict[str, List[Any]]:
    """Parse ind_close_all_DDMMYYYY.csv into compact OHLCV rows keyed by Caveat Emptor index ID."""
    out: Dict[str, List[Any]] = {}
    reader = csv.DictReader(io.StringIO(text))
    for row in reader:
        name = (row.get("Index Name") or "").strip()
        key = INDEX_NAME_MAP.get(name)
        if not key:
            continue
        close = _f(row.get("Closing Index Value"))
        if close <= 0:
            continue
        op = _f(row.get("Open Index Value")) or close
        hi = _f(row.get("High Index Value")) or close
        lo = _f(row.get("Low Index Value")) or close
        pts = _f(row.get("Points Change"), default=0.0)
        prev = round(close - pts, 2) if pts else close
        vol = int(max(0.0, _f(row.get("Volume"))))
        out[key] = [trade_date_iso, round(op, 2), round(hi, 2), round(lo, 2), round(close, 2), vol, prev]
    return out


def compute_indicators(rows: Sequence[Sequence[Any]]) -> Dict[str, Any]:
    """
    Compute SMA 20/50, Wilder RSI(14), Wilder ATR(14), and 52-week high/low
    from ascending [date, open, high, low, close, volume] rows.
    """
    if not rows:
        return {}
    closes = [float(r[4]) for r in rows]
    highs = [float(r[2]) for r in rows]
    lows = [float(r[3]) for r in rows]
    vols = [float(r[5]) for r in rows]

    h52 = round(max(highs[-250:]), 2)
    l52 = round(min(lows[-250:]), 2)
    sma20 = round(sum(closes[-20:]) / 20.0, 2) if len(closes) >= 20 else None
    sma50 = round(sum(closes[-50:]) / 50.0, 2) if len(closes) >= 50 else None
    avg_vol20 = round(sum(vols[-20:]) / 20.0, 2) if len(vols) >= 20 else None

    rsi14: Optional[float] = None
    if len(closes) >= 15:
        gains: List[float] = []
        losses: List[float] = []
        for i in range(1, 15):
            delta = closes[i] - closes[i - 1]
            gains.append(max(0.0, delta))
            losses.append(max(0.0, -delta))
        avg_gain = sum(gains) / 14.0
        avg_loss = sum(losses) / 14.0
        for i in range(15, len(closes)):
            delta = closes[i] - closes[i - 1]
            avg_gain = (avg_gain * 13.0 + max(0.0, delta)) / 14.0
            avg_loss = (avg_loss * 13.0 + max(0.0, -delta)) / 14.0
        if avg_loss == 0.0:
            rsi14 = 100.0 if avg_gain > 0 else 50.0
        else:
            rs = avg_gain / avg_loss
            rsi14 = round(100.0 - (100.0 / (1.0 + rs)), 2)

    atr14: Optional[float] = None
    if len(closes) >= 15:
        trs: List[float] = []
        for i in range(1, len(closes)):
            tr = max(
                highs[i] - lows[i],
                abs(highs[i] - closes[i - 1]),
                abs(lows[i] - closes[i - 1]),
            )
            trs.append(tr)
        atr = sum(trs[:14]) / 14.0
        for tr in trs[14:]:
            atr = (atr * 13.0 + tr) / 14.0
        atr14 = round(atr, 2)

    return {
        "h52": h52,
        "l52": l52,
        "sma20": sma20,
        "sma50": sma50,
        "rsi14": rsi14,
        "atr14": atr14,
        "avgVol20": avg_vol20,
    }


class RateLimitedFetcher:
    def __init__(self, client: httpx.Client, min_interval: float = MIN_REQUEST_INTERVAL) -> None:
        self._client = client
        self._min_interval = min_interval
        self._last_req = 0.0

    def get(self, url: str, retries: int = 2) -> Optional[bytes]:
        for attempt in range(retries + 1):
            wait = self._min_interval - (time.monotonic() - self._last_req)
            if wait > 0:
                time.sleep(wait)
            self._last_req = time.monotonic()
            try:
                resp = self._client.get(url)
            except httpx.HTTPError:
                if attempt < retries:
                    time.sleep(1.0 * (attempt + 1))
                    continue
                return None
            if resp.status_code == 200:
                return resp.content
            if resp.status_code == 404:
                return None
            if attempt < retries and resp.status_code in (429, 500, 502, 503, 504):
                time.sleep(1.5 * (attempt + 1))
                continue
            return None
        return None


def _date_to_ist_close_epoch(iso_day: str) -> float:
    dt = datetime.strptime(iso_day, "%Y-%m-%d").replace(hour=15, minute=30, tzinfo=IST)
    return dt.timestamp()


def _load_existing_history(history_dir: Path) -> Dict[str, List[List[Any]]]:
    histories: Dict[str, List[List[Any]]] = {}
    if not history_dir.is_dir():
        return histories
    for path in history_dir.glob("*.json"):
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
            rows = payload.get("rows") if isinstance(payload, dict) else None
            if isinstance(rows, list):
                histories[path.stem.upper()] = rows
        except (OSError, ValueError):
            continue
    return histories


def run_eod_pipeline(
    *,
    out_dir: Path = DEFAULT_OUT_DIR,
    universe_csv: Path = DEFAULT_UNIVERSE,
    target_sessions: int = MAX_SESSIONS,
    full: bool = False,
) -> Dict[str, Any]:
    wanted = set(load_universe_symbols(universe_csv))
    history_dir = out_dir / "history"
    history_dir.mkdir(parents=True, exist_ok=True)
    meta_path = out_dir / "meta.json"

    existing_as_of: Optional[date] = None
    if not full and meta_path.is_file():
        try:
            old_meta = json.loads(meta_path.read_text(encoding="utf-8"))
            if old_meta.get("asOf"):
                existing_as_of = date.fromisoformat(str(old_meta["asOf"]))
        except (OSError, ValueError):
            existing_as_of = None

    histories = {} if full else _load_existing_history(history_dir)
    prev_closes: Dict[str, float] = {}

    today_ist = datetime.now(IST).date()
    # If running before 18:15 IST on a weekday, latest available bhavcopy is usually prior trading day,
    # though checking today first gracefully 404s if not yet published.
    candidate_days: List[date] = []
    if existing_as_of is not None:
        cur = existing_as_of + timedelta(days=1)
        while cur <= today_ist:
            if cur.weekday() < 5:
                candidate_days.append(cur)
            cur += timedelta(days=1)
    else:
        cur = today_ist
        # ~250 trading days spans ~375 calendar days
        max_lookback = int(target_sessions * 1.6) + 20
        for _ in range(max_lookback):
            if cur.weekday() < 5:
                candidate_days.append(cur)
            cur -= timedelta(days=1)

    fetched_dates: List[str] = []
    try:
        client_cm = httpx.Client(timeout=12.0, http2=True, headers={"User-Agent": USER_AGENT})
    except ImportError:
        client_cm = httpx.Client(timeout=12.0, headers={"User-Agent": USER_AGENT})

    with client_cm as client:
        fetcher = RateLimitedFetcher(client)
        # Iterate newest-first on initial seed so we can stop as soon as we have target_sessions trading days
        ordered_days = candidate_days if existing_as_of is not None else candidate_days
        for day in ordered_days:
            if existing_as_of is None and len(fetched_dates) >= target_sessions:
                break
            ymd = day.strftime("%Y%m%d")
            dmy = day.strftime("%d%m%Y")
            iso_day = day.isoformat()

            bhav_url = f"https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_{ymd}_F_0000.csv.zip"
            bhav_bytes = fetcher.get(bhav_url)
            if not bhav_bytes:
                continue  # weekend / holiday / not yet published

            eq_rows = parse_bhavcopy_zip(bhav_bytes, wanted)
            if not eq_rows:
                continue

            fetched_dates.append(iso_day)
            for sym, row in eq_rows.items():
                date_str, op, hi, lo, cl, vol, prev = row
                histories.setdefault(sym, []).append([date_str, op, hi, lo, cl, vol])
                if iso_day == max(fetched_dates):
                    prev_closes[sym] = prev

            idx_url = f"https://nsearchives.nseindia.com/content/indices/ind_close_all_{dmy}.csv"
            idx_bytes = fetcher.get(idx_url)
            if idx_bytes:
                idx_rows = parse_index_close_csv(idx_bytes.decode("utf-8", errors="replace"), iso_day)
                for key, row in idx_rows.items():
                    date_str, op, hi, lo, cl, vol, prev = row
                    histories.setdefault(key, []).append([date_str, op, hi, lo, cl, vol])
                    if iso_day == max(fetched_dates):
                        prev_closes[key] = prev

            if len(fetched_dates) % 25 == 0:
                print(f"Fetched {len(fetched_dates)} trading days (latest in batch: {iso_day})...", flush=True)

    # Deduplicate, sort ascending by date, and trim to MAX_SESSIONS
    as_of_date = str(existing_as_of) if existing_as_of else ""
    snapshot_symbols: Dict[str, Any] = {}
    history_files: List[str] = []

    for sym, raw_rows in sorted(histories.items()):
        by_date: Dict[str, List[Any]] = {}
        for r in raw_rows:
            if isinstance(r, list) and len(r) >= 6:
                by_date[str(r[0])] = r[:6]
        if not by_date:
            continue
        sorted_rows = [by_date[d] for d in sorted(by_date)[-target_sessions:]]
        last = sorted_rows[-1]
        last_date = str(last[0])
        if last_date > as_of_date:
            as_of_date = last_date

        close = float(last[4])
        prev_close = prev_closes.get(sym) or (float(sorted_rows[-2][4]) if len(sorted_rows) >= 2 else close)
        change = round(close - prev_close, 2)
        change_pct = round((change / prev_close) * 100.0, 2) if prev_close > 0 else 0.0
        indicators = compute_indicators(sorted_rows)

        snapshot_symbols[sym] = {
            "d": last_date,
            "ts": _date_to_ist_close_epoch(last_date),
            "open": last[1],
            "high": last[2],
            "low": last[3],
            "close": close,
            "prevClose": prev_close,
            "change": change,
            "changePct": change_pct,
            "volume": last[5],
            **indicators,
        }

        hist_file = history_dir / f"{sym}.json"
        hist_file.write_text(
            json.dumps({"s": sym, "c": ["date", "open", "high", "low", "close", "volume"], "rows": sorted_rows}, separators=(",", ":")),
            encoding="utf-8",
        )
        history_files.append(f"history/{sym}.json")

    generated_at = datetime.now(IST).isoformat(timespec="seconds")
    snapshot_payload = {
        "asOf": as_of_date,
        "source": "NSE end-of-day files",
        "generatedAt": generated_at,
        "symbols": snapshot_symbols,
    }
    (out_dir / "snapshot.json").write_text(json.dumps(snapshot_payload, separators=(",", ":")), encoding="utf-8")

    # Fetch latest NSE F&O UDiFF bhavcopy for NIFTY & BANKNIFTY OI & PCR
    try:
        ymd = as_of_date.replace("-", "")
        fo_url = f"https://nsearchives.nseindia.com/content/fo/BhavCopy_NSE_FO_0_0_0_{ymd}_F_0000.csv.zip"
        with httpx.Client(http2=False, timeout=20.0, headers={"User-Agent": USER_AGENT}, follow_redirects=True) as fo_client:
            fo_resp = fo_client.get(fo_url)
            if fo_resp.status_code == 200 and fo_resp.content:
                with zipfile.ZipFile(io.BytesIO(fo_resp.content)) as zf:
                    csv_names = [n for n in zf.namelist() if n.lower().endswith(".csv")]
                    if csv_names:
                        fo_text = zf.read(csv_names[0]).decode("utf-8", errors="replace")
                        fo_symbols = parse_fo_bhavcopy_csv(fo_text)
                        if fo_symbols:
                            fno_payload = {
                                "asOf": as_of_date,
                                "source": "NSE F&O EOD bhavcopy",
                                "generatedAt": generated_at,
                                "symbols": fo_symbols,
                            }
                            (out_dir / "fno.json").write_text(json.dumps(fno_payload, separators=(",", ":")), encoding="utf-8")
    except Exception:
        pass

    # Refresh global commodities & USD/INR snapshot (Yahoo query2)
    try:
        comm_quotes: Dict[str, Any] = {}
        with httpx.Client(http2=False, timeout=10.0, headers={"User-Agent": USER_AGENT}, follow_redirects=True) as c_client:
            for c_sym in ("GC=F", "SI=F", "CL=F", "BZ=F", "NG=F", "HG=F", "INR=X"):
                try:
                    c_resp = c_client.get(f"https://query2.finance.yahoo.com/v8/finance/chart/{c_sym}?interval=1d&range=2d")
                    if c_resp.status_code != 200:
                        continue
                    c_res = c_resp.json().get("chart", {}).get("result", [])
                    if not c_res:
                        continue
                    meta = c_res[0].get("meta") or {}
                    ltp = _f(meta.get("regularMarketPrice"))
                    if ltp <= 0:
                        continue
                    prev = _f(meta.get("previousClose") or meta.get("chartPreviousClose"), ltp)
                    chg = round(ltp - prev, 2)
                    pct = round((chg / prev) * 100.0, 2) if prev > 0 else 0.0
                    comm_quotes[c_sym] = {
                        "key": c_sym,
                        "ltp": round(ltp, 2),
                        "change": chg,
                        "changePct": pct,
                        "ts": int(meta.get("regularMarketTime") or 0),
                    }
                except Exception:
                    continue
        if comm_quotes:
            (out_dir / "commodities.json").write_text(
                json.dumps({"asOf": as_of_date, "source": "Yahoo Finance EOD", "quotes": comm_quotes}, separators=(",", ":")),
                encoding="utf-8",
            )
    except Exception:
        pass

    meta_payload = {
        "asOf": as_of_date,
        "asOfTimeIst": "15:30 IST",
        "source": "NSE end-of-day files",
        "generatedAt": generated_at,
        "sessions": target_sessions,
        "symbolCount": sum(1 for k in snapshot_symbols if k in wanted),
        "indexCount": sum(1 for k in snapshot_symbols if k not in wanted),
        "fetchedDaysInRun": len(fetched_dates),
        "files": ["meta.json", "snapshot.json", *history_files[:5], f"... ({len(history_files)} history files)"],
    }
    meta_path.write_text(json.dumps(meta_payload, indent=2) + "\n", encoding="utf-8")
    return meta_payload


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed/update Caveat Emptor static EOD data from nsearchives.nseindia.com")
    parser.add_argument("--days", type=int, default=MAX_SESSIONS, help="Max trading sessions to retain (default 250)")
    parser.add_argument("--full", action="store_true", help="Ignore existing meta.json and rebuild full lookback")
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR, help="Output directory (default frontend/public/data)")
    args = parser.parse_args()

    meta = run_eod_pipeline(out_dir=args.out_dir, target_sessions=max(1, args.days), full=args.full)
    print(json.dumps(meta, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
