#!/usr/bin/env python3
"""Free ($0) daily NSE CM Bhavcopy archiver for Caveat Emptor (CE-014, CE-015, CE-018).

Fetches NSE's official public end-of-day Bhavcopy CSV zip (no paid feed, no API key),
keeps compact canonical raw OHLCV rows for EQ/BE/BZ series under data/bhavcopy/YYYY-MM-DD.csv.gz,
and optionally upserts into Supabase Postgres (`public.market_eod_candles`) when
SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided in the environment.

Usage:
  python3 scripts/archive_nse_bhavcopy.py              # today (IST)
  python3 scripts/archive_nse_bhavcopy.py 2026-12-30   # specific trading date
"""

from __future__ import annotations

import csv
import gzip
import io
import json
import os
import sys
import urllib.error
import urllib.request
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Optional

IST = timezone(timedelta(hours=5, minutes=30))
ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "data" / "bhavcopy"
UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)


def _bhavcopy_url(day_str: str) -> str:
    ymd = day_str.replace("-", "")
    return f"https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_{ymd}_F_0000.csv.zip"


def _opt_float(val: Optional[str]) -> Optional[float]:
    if val is None:
        return None
    s = val.strip()
    if not s:
        return None
    try:
        x = float(s)
        return x if x >= 0 else None
    except ValueError:
        return None


def download_bhavcopy_zip(day_str: str, timeout: int = 20) -> Optional[bytes]:
    url = _bhavcopy_url(day_str)
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": UA,
            "Accept": "application/zip,*/*;q=0.8",
            "Referer": "https://www.nseindia.com/all-reports",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status != 200:
                return None
            return resp.read()
    except urllib.error.HTTPError as exc:
        if exc.code in (403, 404):
            print(f"[bhavcopy] No file for {day_str} (HTTP {exc.code} — holiday/weekend or not published yet).")
            return None
        raise


def parse_bhavcopy_zip(data: bytes, day_str: str) -> List[Dict[str, object]]:
    rows: List[Dict[str, object]] = []
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        csv_names = [n for n in zf.namelist() if n.lower().endswith(".csv")]
        if not csv_names:
            return []
        with zf.open(csv_names[0]) as raw:
            reader = csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig"))
            for r in reader:
                series = (r.get("SctySrs") or r.get("SERIES") or "").strip().upper()
                if series not in ("EQ", "BE", "BZ", "SM"):
                    continue
                symbol = (r.get("TckrSymb") or r.get("SYMBOL") or "").strip().upper()
                if not symbol:
                    continue
                close = _opt_float(r.get("ClsPric") or r.get("CLOSE"))
                if close is None or close <= 0:
                    continue
                op = _opt_float(r.get("OpnPric") or r.get("OPEN"))
                hi = _opt_float(r.get("HghPric") or r.get("HIGH"))
                lo = _opt_float(r.get("LwPric") or r.get("LOW"))
                if hi is not None and lo is not None and hi < lo:
                    hi = lo = None
                vol = _opt_float(r.get("TtlTradgVol") or r.get("TOTTRDQTY"))
                rows.append(
                    {
                        "symbol": f"{symbol}.NS",
                        "exchange": "NSE",
                        "timeframe": "1d",
                        "session_id": day_str,
                        "open": op,
                        "high": hi,
                        "low": lo,
                        "close": close,
                        "volume": vol,
                        "source": "nse_bhavcopy",
                        "is_complete": True,
                        "is_adjusted": False,
                    }
                )
    return rows


def write_archive_csv_gz(day_str: str, rows: List[Dict[str, object]]) -> Path:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"{day_str}.csv.gz"
    fieldnames = [
        "symbol", "exchange", "timeframe", "session_id",
        "open", "high", "low", "close", "volume",
        "source", "is_complete", "is_adjusted",
    ]
    with gzip.open(out_path, "wt", encoding="utf-8", newline="") as gz:
        writer = csv.DictWriter(gz, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
    return out_path


def upsert_supabase(rows: List[Dict[str, object]], batch_size: int = 500) -> int:
    supa_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not supa_url or not service_key or not rows:
        return 0
    endpoint = f"{supa_url}/rest/v1/market_eod_candles?on_conflict=symbol,exchange,timeframe,session_id"
    sent = 0
    for i in range(0, len(rows), batch_size):
        chunk = rows[i : i + batch_size]
        req = urllib.request.Request(
            endpoint,
            data=json.dumps(chunk).encode("utf-8"),
            method="POST",
            headers={
                "apikey": service_key,
                "Authorization": f"Bearer {service_key}",
                "Content-Type": "application/json",
                "Prefer": "resolution=merge-duplicates,return=minimal",
            },
        )
        with urllib.request.urlopen(req, timeout=20) as resp:
            if resp.status not in (200, 201, 204):
                raise RuntimeError(f"Supabase upsert failed: HTTP {resp.status}")
        sent += len(chunk)
    return sent


def main() -> int:
    day_str = sys.argv[1] if len(sys.argv) > 1 else datetime.now(IST).strftime("%Y-%m-%d")
    datetime.strptime(day_str, "%Y-%m-%d")  # validate format
    raw_zip = download_bhavcopy_zip(day_str)
    if raw_zip is None:
        return 0
    rows = parse_bhavcopy_zip(raw_zip, day_str)
    if not rows:
        print(f"[bhavcopy] Parsed 0 equity rows for {day_str}.")
        return 0
    out_path = write_archive_csv_gz(day_str, rows)
    print(f"[bhavcopy] Archived {len(rows)} canonical raw EOD rows -> {out_path}")
    synced = upsert_supabase(rows)
    if synced:
        print(f"[bhavcopy] Upserted {synced} rows into Supabase public.market_eod_candles")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
