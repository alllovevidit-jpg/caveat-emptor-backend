#!/usr/bin/env python3
"""Fetch official NSE FII/DII cash flow and recent bulk/block deals.

Gracefully degrades if NSE blocks or times out on the runner IP:
- Never fabricates numbers.
- Preserves any previously saved non-empty snapshot when a refresh fails.
- Writes frontend/public/data/institutional.json with transparent status fields.
"""

from __future__ import annotations

import datetime as dt
import json
from pathlib import Path
from typing import Any

import httpx

ROOT = Path(__file__).resolve().parents[1]
OUT_PATH = ROOT / "frontend" / "public" / "data" / "institutional.json"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://www.nseindia.com/reports/fii-dii",
}


def _to_float(val: Any) -> float | None:
    if val is None or val == "":
        return None
    try:
        return round(float(str(val).replace(",", "").strip()), 2)
    except (ValueError, TypeError):
        return None


def _load_existing() -> dict[str, Any]:
    if not OUT_PATH.exists():
        return {"available": False, "asOf": None, "source": "NSE India", "fiiDii": [], "largeDeals": []}
    try:
        return json.loads(OUT_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {"available": False, "asOf": None, "source": "NSE India", "fiiDii": [], "largeDeals": []}


def fetch_nse_institutional() -> tuple[list[dict[str, Any]], list[dict[str, Any]], str | None]:
    fii_dii: list[dict[str, Any]] = []
    large_deals: list[dict[str, Any]] = []
    as_of: str | None = None

    with httpx.Client(http2=True, headers=HEADERS, timeout=12.0, follow_redirects=True) as client:
        # Warm session cookies on NSE homepage first.
        try:
            client.get("https://www.nseindia.com/")
        except Exception:
            pass

        # 1. FII / DII trading activity (cash segment, ₹ Cr)
        try:
            r = client.get("https://www.nseindia.com/api/fiidiiTradeReact")
            if r.status_code == 200:
                rows = r.json()
                if isinstance(rows, list):
                    for item in rows:
                        cat = str(item.get("category") or "").strip()
                        if not cat:
                            continue
                        d = str(item.get("date") or "").strip() or None
                        if d and not as_of:
                            as_of = d
                        fii_dii.append(
                            {
                                "category": cat,
                                "date": d,
                                "buyValue": _to_float(item.get("buyValue")),
                                "sellValue": _to_float(item.get("sellValue")),
                                "netValue": _to_float(item.get("netValue")),
                            }
                        )
        except Exception as exc:
            print(f"[institutional] FII/DII fetch skipped: {exc}")

        # 2. Recent bulk / block large deals
        try:
            r2 = client.get("https://www.nseindia.com/api/snapshot-capital-market-largedeal")
            if r2.status_code == 200:
                payload = r2.json()
                if isinstance(payload, dict):
                    for kind in ("BULK_DEALS_DATA", "BLOCK_DEALS_DATA"):
                        items = payload.get(kind) or []
                        if not isinstance(items, list):
                            continue
                        for d in items[:15]:
                            sym = str(d.get("symbol") or "").strip()
                            if not sym:
                                continue
                            large_deals.append(
                                {
                                    "type": "BULK" if "BULK" in kind else "BLOCK",
                                    "symbol": sym,
                                    "client": str(d.get("clientName") or "").strip(),
                                    "side": str(d.get("buySell") or "").strip().upper(),
                                    "qty": _to_float(d.get("qty")),
                                    "price": _to_float(d.get("watp")),
                                    "date": str(d.get("date") or "").strip() or None,
                                }
                            )
        except Exception as exc:
            print(f"[institutional] Large deals fetch skipped: {exc}")

    return fii_dii, large_deals, as_of


def main() -> int:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    existing = _load_existing()
    now_iso = dt.datetime.now(dt.timezone.utc).isoformat()

    fii_dii, large_deals, as_of = fetch_nse_institutional()
    if fii_dii or large_deals:
        payload = {
            "available": True,
            "stale": False,
            "asOf": as_of or now_iso[:10],
            "updatedAt": now_iso,
            "source": "NSE India",
            "fiiDii": fii_dii if fii_dii else existing.get("fiiDii", []),
            "largeDeals": large_deals if large_deals else existing.get("largeDeals", []),
        }
        OUT_PATH.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        print(f"[institutional] Saved {len(fii_dii)} FII/DII rows, {len(large_deals)} large deals.")
    else:
        # Preserve prior real snapshot if one existed, only flag stale.
        payload = {
            "available": bool(existing.get("fiiDii") or existing.get("largeDeals")),
            "stale": True,
            "asOf": existing.get("asOf"),
            "updatedAt": existing.get("updatedAt") or now_iso,
            "lastAttemptAt": now_iso,
            "source": "NSE India",
            "fiiDii": existing.get("fiiDii", []),
            "largeDeals": existing.get("largeDeals", []),
        }
        OUT_PATH.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        print("[institutional] NSE endpoints unreachable; preserved prior snapshot cleanly.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
