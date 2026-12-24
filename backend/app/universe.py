"""NIFTY 500 constituent metadata and validation."""

from __future__ import annotations

import csv
import io
import re
from pathlib import Path
from typing import TypedDict

NIFTY500_CSV_URL = "https://www.niftyindices.com/IndexConstituent/ind_nifty500list.csv"
NIFTY500_SNAPSHOT_PATH = Path(__file__).with_name("nifty500_universe.csv")
_SYMBOL_RE = re.compile(r"^[A-Z0-9&-]{1,20}$")
# BAGMANE's NSE chart has one candle; the same REIT has established BSE history.
_YAHOO_SYMBOL_OVERRIDES = {"BAGMANE": "BAGMANE.BO"}


class Constituent(TypedDict):
    ticker: str
    symbol: str
    name: str
    sector: str
    series: str
    isin: str


def yahoo_symbol_for_constituent(constituent: Constituent) -> str:
    ticker = constituent["ticker"]
    return _YAHOO_SYMBOL_OVERRIDES.get(ticker, f"{ticker}.NS")


def parse_nifty500_csv(text: str, minimum_count: int = 450) -> list[Constituent]:
    reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    required = {"Company Name", "Industry", "Symbol", "Series"}
    if not reader.fieldnames or not required.issubset(reader.fieldnames):
        raise ValueError("NIFTY 500 CSV is missing required columns")

    rows: list[Constituent] = []
    seen: set[str] = set()
    for row in reader:
        series = (row.get("Series") or "").strip().upper()
        ticker = (row.get("Symbol") or "").strip().upper()
        name = (row.get("Company Name") or "").strip()
        sector = (row.get("Industry") or "").strip()
        isin = (row.get("ISIN Code") or "").strip().upper()
        if not _SYMBOL_RE.fullmatch(ticker) or not name or not sector or not series:
            raise ValueError(f"Invalid NIFTY 500 constituent row for {ticker or 'unknown symbol'}")
        if ticker in seen:
            raise ValueError(f"Duplicate NIFTY 500 symbol: {ticker}")
        seen.add(ticker)
        rows.append({"ticker": ticker, "symbol": f"{ticker}.NS", "name": name, "sector": sector, "series": series, "isin": isin})

    if not minimum_count <= len(rows) <= 550:
        raise ValueError(f"Unexpected NIFTY 500 constituent count: {len(rows)}")
    return rows


def load_nifty500_snapshot() -> list[Constituent]:
    return parse_nifty500_csv(NIFTY500_SNAPSHOT_PATH.read_text(encoding="utf-8-sig"))
