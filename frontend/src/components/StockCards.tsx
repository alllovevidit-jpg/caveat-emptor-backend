import React, { memo, useEffect, useRef, useState } from "react";
import { dirClass, dirOf, fmtCompact, fmtCurrency, fmtDirPct, fmtINR, fmtPct, istTimestamp, tickerOf } from "../lib/format";
import { classifyQuoteFreshness, quoteSourceName } from "../lib/freshness";
import type { Direction } from "../lib/format";
import type { FeedState, Row, SortKey } from "../types/market";
import { StarIcon, StockAvatar, VerdictChip } from "./BrandPrimitives";

export interface TileProps {
  row: Row;
  hist?: [number, number][];
  unavailable: boolean;
  starred: boolean;
  held: boolean;
  feed: FeedState;
  nowMs: number;
  active: boolean;
  onOpen: (symbol: string) => void;
  onStar: (symbol: string) => void;
}

/** Subtle restrained tint rather than loud neon gradients. */
function cardToneStyle(pct: number, live: boolean): React.CSSProperties {
  if (!live || Math.abs(pct) < 0.005) return {};
  const k = Math.min(Math.abs(pct) / 4, 1);
  const mixPct = (3.5 + k * 8).toFixed(1);
  const toneVar = pct > 0 ? "var(--up)" : "var(--down)";
  return {
    background: `linear-gradient(160deg, color-mix(in srgb, ${toneVar} ${mixPct}%, var(--card)), var(--card) 58%)`,
  };
}

function Sparkline({ hist, dir }: { hist?: [number, number][]; dir: Direction }) {
  if (!hist || hist.length < 2) {
    return <span className="tile-spark tile-spark-empty" aria-hidden="true" />;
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
  nowMs,
  active,
  onOpen,
  onStar,
}: TileProps) {
  const { stock, quote } = row;
  const live = Boolean(quote);
  const price = row.price;
  const pct = row.pct;
  const toneDir = dirOf(pct);
  const freshness = classifyQuoteFreshness(quote, feed, nowMs, unavailable);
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
      style={cardToneStyle(pct, live)}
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
        <span className="tile-price">{live ? fmtCurrency(price) : "Unavailable"}</span>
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

export function StockTable({
  rows,
  missingSet,
  watchSet,
  heldSet,
  feed,
  nowMs,
  selected,
  sort,
  onSort,
  onOpen,
  onStar,
}: {
  rows: Row[];
  missingSet: Set<string>;
  watchSet: Set<string>;
  heldSet: Set<string>;
  feed: FeedState;
  nowMs: number;
  selected: string | null;
  sort: SortKey;
  onSort: (next: SortKey) => void;
  onOpen: (symbol: string) => void;
  onStar: (symbol: string) => void;
}) {
  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLTableRowElement>, symbol: string) => {
    const target = e.target as HTMLElement;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = e.currentTarget.nextElementSibling as HTMLElement | null;
      next?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = e.currentTarget.previousElementSibling as HTMLElement | null;
      prev?.focus();
    } else if (e.key === "Enter" && target.tagName !== "BUTTON") {
      e.preventDefault();
      onOpen(symbol);
    } else if ((e.key === "s" || e.key === "S") && target.tagName !== "INPUT") {
      e.preventDefault();
      onStar(symbol);
    }
  };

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

  return (
    <div className="list">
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
            <th scope="col" className="col-num" aria-sort={sortState("losers", "gainers")}>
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
          {rows.map((r) => {
            const { stock, quote, signal } = r;
            const live = Boolean(quote);
            const dir = dirOf(r.pct);
            const starred = watchSet.has(stock.symbol);
            const held = heldSet.has(stock.symbol);
            const unavailable = missingSet.has(stock.symbol);
            const freshness = classifyQuoteFreshness(quote, feed, nowMs, unavailable);
            const active = selected === stock.symbol;

            return (
              <tr
                key={stock.symbol}
                data-stock-row="true"
                tabIndex={0}
                className={`trow ${active ? "trow-active" : ""}`}
                onKeyDown={(e) => handleRowKeyDown(e, stock.symbol)}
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
                  <span className="lrow-price">{live ? fmtCurrency(r.price) : "—"}</span>
                  <span className={`tcell-sub-pct ${live ? dirClass(dir) : "muted"}`}>{live ? fmtDirPct(r.pct) : ""}</span>
                </td>
                <td className={`col-num tcell-pct ${live ? dirClass(dir) : "muted"}`}>{live ? fmtDirPct(r.pct) : "—"}</td>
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
          })}
        </tbody>
      </table>
    </div>
  );
}
