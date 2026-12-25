#!/usr/bin/env python3
"""Zero-dependency Caveat Emptor CLI (inspired by zerodha/kite-cli).

Usage:
    python3 scripts/ce_cli.py breadth
    python3 scripts/ce_cli.py movers [gainers|losers]
    python3 scripts/ce_cli.py stock RELIANCE
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INSIGHTS = ROOT / "frontend/public/data/daily-insights.json"
SNAPSHOT = ROOT / "frontend/public/data/snapshot.json"


def _load(p: Path) -> dict:
    return json.loads(p.read_text(encoding="utf-8"))


def cmd_breadth() -> None:
    d = _load(INSIGHTS)
    b = d["breadth"]
    print(f"Caveat Emptor — NIFTY 500 Breadth ({d['asOf']} {d['asOfTimeIst']})")
    print(f"  Advancing : {b['adv']} ({b['advPct']}%)  |  Declining: {b['dec']}  |  A/D: {b['adRatio']}")
    print(f"  > SMA 20  : {b['pctAboveSma20']}%  |  > SMA 50: {b['pctAboveSma50']}%")
    print(f"  Near 52WH : {b['nearHigh52Count']}  |  Near 52WL: {b['nearLow52Count']}")


def cmd_movers(side: str = "gainers") -> None:
    d = _load(INSIGHTS)
    items = d["losers"] if side == "losers" else d["gainers"]
    print(f"Top 5 {side.title()} ({d['asOf']}):")
    for x in items:
        pct = float(x["changePct"])
        print(f"  {x['symbol']:<12} ₹{x['close']:>9.2f}  ({pct:+.2f}%)  [{x['industry']}]")


def cmd_stock(symbol: str) -> None:
    sym = symbol.upper().removesuffix(".NS")
    s = _load(SNAPSHOT).get("symbols", {}).get(sym)
    if not s:
        print(f"Symbol not found in snapshot: {sym}")
        sys.exit(1)
    print(f"{sym} ({s.get('d', 'latest')}) — Close ₹{s['close']:.2f} ({s['changePct']:+.2f}%)")
    print(f"  SMA20: {s.get('sma20')}  SMA50: {s.get('sma50')}  RSI14: {s.get('rsi14')}  ATR14: {s.get('atr14')}")
    print(f"  52W Range: ₹{s.get('l52')} – ₹{s.get('h52')}  Vol: {s.get('volume')} (20D avg: {s.get('avgVol20')})")


def main() -> None:
    args = sys.argv[1:]
    cmd = args[0] if args else "breadth"
    if cmd == "breadth":
        cmd_breadth()
    elif cmd == "movers":
        cmd_movers(args[1] if len(args) > 1 else "gainers")
    elif cmd == "stock" and len(args) > 1:
        cmd_stock(args[1])
    else:
        print(__doc__.strip())
        sys.exit(1)


if __name__ == "__main__":
    main()
