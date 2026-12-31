import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { dirClass, dirOf, fmtCompact, fmtCurrency, fmtDirPct, fmtINR, fmtNum, fmtPct, istTimestamp, tickerOf } from "../lib/format";
import { classifyQuoteFreshness, quoteSourceName } from "../lib/freshness";
import type { Direction } from "../lib/format";
import type { FeedState, Group, Row, SortKey } from "../types/market";
import { StarIcon, StockAvatar, VerdictChip } from "./BrandPrimitives";
import { LivePct, LivePrice } from "./LivePrice";

export interface TileProps {
  row: Row;
  hist?: [number, number][];
  unavailable: boolean;
  starred: boolean;
  held: boolean;
  feed: FeedState;
  active: boolean;
  onOpen: (symbol: string) => void;
  onStar: (symbol: string) => void;
}

export function Sparkline({ hist, dir }: { hist?: [number, number][]; dir: Direction }) {
  if (!hist || hist.length < 2) {
    return (
      <span className="tile-spark tile-spark-empty muted small" title="30-day history unavailable" aria-label="No 30-day history">
        —
      </span>
    );
  }
  const slice = hist.slice(-20);
  const vals = slice.map((p) => p[1]);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const w = 68;
  const h = 28;
  const pad = 2;
  const pts = vals
    .map((v, idx) => {
      const x = ((idx / (vals.length - 1)) * (w - pad * 2) + pad).toFixed(1);
      const y = (h - pad - ((v - min) / span) * (h - pad * 2)).toFixed(1);
      return `${x},${y}`;
    })
    .join(" ");
  const stroke = dir === "up" ? "var(--up)" : dir === "down" ? "var(--down)" : "var(--flat)";

  return (
    <svg className="tile-spark" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <polyline fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
}

export const Tile = memo(function Tile({
  row,
  hist,
  unavailable,
  starred,
  held,
  feed,
  active,
  onOpen,
  onStar,
}: TileProps) {
  const { stock, quote } = row;
  const live = Boolean(quote);
  const price = row.price;
  const pct = row.pct;
  const toneDir = dirOf(pct);
  const freshness = classifyQuoteFreshness(quote, feed, feed.receivedAt || 0, unavailable);
  const staleQuote = freshness.kind === "stale";

  const prev = useRef(price);
  const [pulse, setPulse] = useState(0);
  const [dir, setDir] = useState<"up" | "down">("up");
  useEffect(() => {
    if (price === prev.current) return;
    const first = prev.current === 0;
    const nextDir = price > prev.current ? "up" : "down";
    prev.current = price;
    if (!first) {
      const id = requestAnimationFrame(() => {
        setDir(nextDir);
        setPulse((n) => n + 1);
      });
      return () => cancelAnimationFrame(id);
    }
  }, [price]);

  if (!live && !unavailable) {
    return (
      <article className="tile-card tile-skeleton" aria-busy="true" aria-label={`Loading ${stock.name}`}>
        <span className="tile-rail" aria-hidden="true" />
        <div className="tile-head">
          <span className="skel skel-avatar" aria-hidden="true" />
          <span className="skel skel-sym" aria-hidden="true" />
          <span className="skel skel-star" aria-hidden="true" />
        </div>
        <div className="skel skel-name" aria-hidden="true" />
        <div className="tile-mid">
          <span className="skel skel-price" aria-hidden="true" />
          <span className="skel skel-pill" aria-hidden="true" />
        </div>
        <div className="tile-foot">
          <span className="skel skel-spark" aria-hidden="true" />
          <span className="skel skel-time" aria-hidden="true" />
        </div>
      </article>
    );
  }

  return (
    <article
      className={`tile-card ${live ? `tile-${toneDir}` : "tile-unavail"} ${active ? "tile-active" : ""}`}
    >
      <span className="tile-rail" aria-hidden="true" />
      {pulse > 0 && <span key={pulse} className={`tile-ping ping-${dir}`} aria-hidden="true" />}

      <div className="tile-head">
        <StockAvatar symbol={stock.symbol} />
        <button
          type="button"
          className="tile-open"
          aria-label={`${stock.name}${live ? `, ${fmtINR(price)} rupees, ${fmtPct(pct)}` : ", waiting for price"}`}
          onClick={() => onOpen(stock.symbol)}
        >
          <span className="tile-sym">{tickerOf(stock.symbol)}</span>
          {held && <span className="dot-held" title="In your portfolio" />}
        </button>
        <button
          type="button"
          className={`star ${starred ? "star-on" : ""}`}
          aria-label={starred ? `Remove ${stock.name} from watchlist` : `Add ${stock.name} to watchlist`}
          aria-pressed={starred}
          onClick={() => onStar(stock.symbol)}
        >
          <StarIcon filled={starred} size={20} />
        </button>
      </div>

      <div className="tile-name" title={stock.name}>
        {stock.name}
      </div>

      <div className="tile-mid">
        <span className="tile-price">{live ? <LivePrice value={price} prefix="₹" /> : "Unavailable"}</span>
        {live && <span className={`pill pill-${toneDir}`}>{fmtDirPct(pct)}</span>}
      </div>

      <div className="tile-foot">
        <Sparkline hist={hist} dir={toneDir} />
        <span
          className={`tile-time ${staleQuote ? "tile-time-bad" : quote?.timestampEstimated ? "tile-time-stale" : ""}`}
          title={
            quote?.timestampEstimated
              ? "The provider did not supply a valid market timestamp; this is when the backend received the quote."
              : freshness.title
          }
        >
          {quote
            ? `${quoteSourceName(quote.source, quote.exchange)} · ${quote.timestampEstimated ? "Recv " : ""}${istTimestamp(quote.ts)} IST`
            : "No provider quote"}
        </span>
      </div>
    </article>
  );
});

interface StockTableRowProps {
  row: Row;
  unavailable: boolean;
  starred: boolean;
  held: boolean;
  feed: FeedState;
  active: boolean;
  onOpen: (symbol: string) => void;
  onStar: (symbol: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTableRowElement>) => void;
}

const StockTableRow = memo(function StockTableRow({
  row: r,
  unavailable,
  starred,
  held,
  feed,
  active,
  onOpen,
  onStar,
  onKeyDown,
}: StockTableRowProps) {
  const { stock, quote, signal } = r;
  const live = Boolean(quote);
  const dir = dirOf(r.pct);
  const freshness = classifyQuoteFreshness(quote, feed, feed.receivedAt || 0, unavailable);

  return (
    <tr
      data-stock-row="true"
      data-symbol={stock.symbol}
      tabIndex={0}
      className={`trow ${active ? "trow-active" : ""}`}
      onKeyDown={onKeyDown}
    >
      <td className="tcell-id">
        <div className="tcell-id-wrap">
          <button
            type="button"
            className={`star star-sm ${starred ? "star-on" : ""}`}
            aria-label={starred ? `Remove ${stock.name} from watchlist` : `Add ${stock.name} to watchlist`}
            aria-pressed={starred}
            onClick={() => onStar(stock.symbol)}
          >
            <StarIcon filled={starred} size={18} />
          </button>
          <button type="button" className="trow-open" onClick={() => onOpen(stock.symbol)}>
            <span className="lrow-sym">
              {tickerOf(stock.symbol)} {held && <span className="dot-held" title="In your portfolio" />}
            </span>
            <span className="lrow-name" title={stock.name}>
              {stock.name}
            </span>
          </button>
        </div>
      </td>
      <td className="col-num tcell-price">
        <span className="lrow-price">{live ? <LivePrice value={r.price} prefix="₹" /> : "—"}</span>
        <span className={`tcell-sub-pct ${live ? dirClass(dir) : "muted"}`}>{live ? fmtDirPct(r.pct) : ""}</span>
      </td>
      <td className={`col-num tcell-pct ${live ? dirClass(dir) : "muted"}`}>{live ? <LivePct value={r.pct} /> : "—"}</td>
      <td className="col-num col-hide-sm num">
        {quote && quote.high > 0 ? `${fmtCurrency(quote.low)} – ${fmtCurrency(quote.high)}` : "—"}
      </td>
      <td className="col-num col-hide-sm num">{quote && quote.volume > 0 ? fmtCompact(quote.volume) : "—"}</td>
      <td className="col-hide-sm">
        {signal ? (
          <span className="tcell-sig">
            <VerdictChip verdict={signal.verdict} prelim={signal.partial} />
            <span className="num muted">{signal.score}</span>
          </span>
        ) : (
          <span className="muted">—</span>
        )}
      </td>
      <td className="col-hide-sm">
        <span className="lrow-source-wrap" title={freshness.title}>
          <span className={`fresh-badge ${freshness.cssClass}`}>{freshness.badge}</span>
          <span className={`lrow-source ${freshness.kind === "stale" ? "tile-time-bad" : quote?.timestampEstimated ? "tile-time-stale" : ""}`}>
            {quote ? `${quoteSourceName(quote.source, quote.exchange)} · ${istTimestamp(quote.ts)} IST` : unavailable ? "Unavailable" : "Waiting"}
          </span>
        </span>
      </td>
    </tr>
  );
});

const EST_ROW_H = 54;
const OVERSCAN_PX = 1080;
const WIN_STEP = 10;

type TableItem =
  | { kind: "group"; name: string; count: number; avg: number | null }
  | { kind: "row"; row: Row };

export function StockTable({
  rows,
  groups,
  missingSet,
  watchSet,
  heldSet,
  feed,
  selected,
  sort,
  onSort,
  onOpen,
  onStar,
}: {
  rows: Row[];
  groups?: Group[];
  missingSet: Set<string>;
  watchSet: Set<string>;
  heldSet: Set<string>;
  feed: FeedState;
  selected: string | null;
  sort: SortKey;
  onSort: (next: SortKey) => void;
  onOpen: (symbol: string) => void;
  onStar: (symbol: string) => void;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const topOffsetRef = useRef(0);

  const items: TableItem[] = useMemo(() => {
    if (!groups || groups.length === 0) {
      return rows.map((row) => ({ kind: "row", row }));
    }
    const out: TableItem[] = [];
    for (const grp of groups) {
      if (grp.name) out.push({ kind: "group", name: grp.name, count: grp.rows.length, avg: grp.avg });
      for (const row of grp.rows) out.push({ kind: "row", row });
    }
    return out;
  }, [groups, rows]);

  const shouldWindow = items.length > 48;
  const [winRange, setWinRange] = useState<[number, number, number]>([0, 48, EST_ROW_H]);

  const measureAndSlice = useCallback(() => {
    if (!shouldWindow) return;
    const rh = EST_ROW_H;
    const topDoc = topOffsetRef.current;
    const scrollY = typeof window !== "undefined" ? window.scrollY : 0;
    const vh = typeof window !== "undefined" ? window.innerHeight : 900;
    const relTop = Math.max(0, scrollY - OVERSCAN_PX - topDoc);
    const relBot = Math.max(0, scrollY + vh + OVERSCAN_PX - topDoc);
    const rawStart = Math.floor(relTop / rh);
    const rawEnd = Math.ceil(relBot / rh);
    const start = Math.max(0, Math.floor(rawStart / WIN_STEP) * WIN_STEP);
    const end = Math.min(items.length, Math.max(start + 40, Math.ceil(rawEnd / WIN_STEP) * WIN_STEP));
    setWinRange((prev) => (prev[0] === start && prev[1] === end ? prev : [start, end, rh]));
  }, [shouldWindow, items.length]);

  useLayoutEffect(() => {
    if (!shouldWindow) return;
    const el = wrapRef.current;
    if (!el) return;
    const syncTop = () => {
      const rect = el.getBoundingClientRect();
      topOffsetRef.current = rect.top + window.scrollY + 40;
      measureAndSlice();
    };
    syncTop();
    window.addEventListener("resize", syncTop, { passive: true });
    return () => window.removeEventListener("resize", syncTop);
  }, [shouldWindow, items.length, measureAndSlice]);

  useEffect(() => {
    if (!shouldWindow) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        measureAndSlice();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [shouldWindow, measureAndSlice]);

  const handleRowKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTableRowElement>) => {
      const target = e.target as HTMLElement;
      const symbol = e.currentTarget.dataset.symbol ?? "";
      if (e.key === "ArrowDown") {
        e.preventDefault();
        let next = e.currentTarget.nextElementSibling as HTMLElement | null;
        while (next && !next.dataset.stockRow) next = next.nextElementSibling as HTMLElement | null;
        if (next) next.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        let prev = e.currentTarget.previousElementSibling as HTMLElement | null;
        while (prev && !prev.dataset.stockRow) prev = prev.previousElementSibling as HTMLElement | null;
        if (prev) prev.focus();
      } else if (e.key === "Enter" && target.tagName !== "BUTTON" && symbol) {
        e.preventDefault();
        onOpen(symbol);
      } else if ((e.key === "s" || e.key === "S") && target.tagName !== "INPUT" && symbol) {
        e.preventDefault();
        onStar(symbol);
      }
    },
    [onOpen, onStar]
  );

  const toggleSort = (primary: SortKey, secondary?: SortKey) => {
    if (sort === primary) {
      onSort(secondary ?? "default");
    } else if (secondary && sort === secondary) {
      onSort("default");
    } else {
      onSort(primary);
    }
  };

  const sortState = (ascKey: SortKey | null, descKey: SortKey | null): "ascending" | "descending" | "none" => {
    if (ascKey && sort === ascKey) return "ascending";
    if (descKey && sort === descKey) return "descending";
    return "none";
  };

  const [startIdx, endIdx, rowH] = shouldWindow
    ? [Math.min(winRange[0], items.length), Math.min(winRange[1], items.length), winRange[2]]
    : [0, items.length, EST_ROW_H];
  const visibleSlice = shouldWindow ? items.slice(startIdx, endIdx) : items;
  const topPad = shouldWindow ? startIdx * rowH : 0;
  const botPad = shouldWindow ? Math.max(0, items.length - endIdx) * rowH : 0;

  return (
    <div ref={wrapRef} className="list">
      <table className="stock-table">
        <thead>
          <tr>
            <th scope="col" aria-sort={sortState("name", null)}>
              <button type="button" className="th-sort" onClick={() => toggleSort("name")}>
                Symbol / Name {sort === "name" ? "▲" : ""}
              </button>
            </th>
            <th scope="col" className="col-num" aria-sort={sortState(null, "price")}>
              <button type="button" className="th-sort th-sort-num" onClick={() => toggleSort("price")}>
                Price {sort === "price" ? "▼" : ""}
              </button>
            </th>
            <th scope="col" className="col-num tcell-pct" aria-sort={sortState("losers", "gainers")}>
              <button type="button" className="th-sort th-sort-num" onClick={() => toggleSort("gainers", "losers")}>
                Change % {sort === "gainers" ? "▼" : sort === "losers" ? "▲" : ""}
              </button>
            </th>
            <th scope="col" className="col-num col-hide-sm">
              Day range
            </th>
            <th scope="col" className="col-num col-hide-sm" aria-sort={sortState(null, "turnover")}>
              <button type="button" className="th-sort th-sort-num" onClick={() => toggleSort("turnover")}>
                Volume {sort === "turnover" ? "▼" : ""}
              </button>
            </th>
            <th scope="col" className="col-hide-sm" aria-sort={sortState(null, "score")}>
              <button type="button" className="th-sort" onClick={() => toggleSort("score")}>
                Signal {sort === "score" ? "▼" : ""}
              </button>
            </th>
            <th scope="col" className="col-hide-sm">
              Source / Time
            </th>
          </tr>
        </thead>
        <tbody>
          {topPad > 0 && (
            <tr style={{ height: topPad }} aria-hidden="true">
              <td colSpan={7} style={{ padding: 0, border: 0 }} />
            </tr>
          )}
          {visibleSlice.map((item) => {
            if (item.kind === "group") {
              return (
                <tr key={`grp:${item.name}`} className="trow-group">
                  <th colSpan={7} scope="colgroup">
                    <div className="trow-group-inner">
                      <span className="trow-group-name">{item.name}</span>
                      <span className="muted small num">{fmtNum(item.count)}</span>
                      {item.avg !== null && (
                        <span className={`section-avg ${dirClass(dirOf(item.avg))}`}>{fmtDirPct(item.avg)}</span>
                      )}
                    </div>
                  </th>
                </tr>
              );
            }
            const r = item.row;
            return (
              <StockTableRow
                key={r.stock.symbol}
                row={r}
                unavailable={missingSet.has(r.stock.symbol)}
                starred={watchSet.has(r.stock.symbol)}
                held={heldSet.has(r.stock.symbol)}
                feed={feed}
                active={selected === r.stock.symbol}
                onOpen={onOpen}
                onStar={onStar}
                onKeyDown={handleRowKeyDown}
              />
            );
          })}
          {botPad > 0 && (
            <tr style={{ height: botPad }} aria-hidden="true">
              <td colSpan={7} style={{ padding: 0, border: 0 }} />
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
