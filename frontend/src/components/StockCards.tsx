import React, { memo, useEffect, useRef, useState } from "react";
import { groupOf } from "../data/universe";
import { fmtCurrency, fmtINR, fmtNum, fmtPct, istTimestamp, tickerOf } from "../lib/format";
import { classifyQuoteFreshness, quoteSourceName } from "../lib/freshness";
import { clamp, EVIDENCE_LABEL, isBuy, sizePosition } from "../lib/quant";
import type { Evidence, FeedState, Row } from "../types/market";
import { ScoreRing, StarIcon, StockAvatar, VerdictChip } from "./BrandPrimitives";

export interface TileProps {
  row: Row;
  unavailable: boolean;
  starred: boolean;
  held: boolean;
  heldQty: number;
  heldPnlPct: number | null;
  riskBudget: number;
  evidence: Evidence;
  feed: FeedState;
  nowMs: number;
  active: boolean;
  onOpen: (symbol: string) => void;
  onStar: (symbol: string) => void;
  onTrade: (symbol: string, dir: 1 | -1) => void;
}

/** Subtle restrained tint rather than loud neon gradients. */
function cardToneStyle(pct: number, live: boolean): React.CSSProperties {
  if (!live) return {};
  const k = Math.min(Math.abs(pct) / 4, 1);
  const rgb = pct >= 0 ? "52,211,153" : "251,113,133";
  return {
    background: `linear-gradient(160deg, rgba(${rgb},${(0.035 + k * 0.08).toFixed(3)}), rgba(18,26,43,0.96) 55%)`,
  };
}

export const Tile = memo(function Tile({
  row,
  unavailable,
  starred,
  held,
  heldQty,
  heldPnlPct,
  riskBudget,
  evidence,
  feed,
  nowMs,
  active,
  onOpen,
  onStar,
  onTrade,
}: TileProps) {
  const { stock, quote, signal } = row;
  const live = Boolean(quote);
  const price = row.price;
  const pct = row.pct;
  const up = pct >= 0;
  const freshness = classifyQuoteFreshness(quote, feed, nowMs, unavailable);
  const staleQuote = freshness.kind === "stale";
  const rangePos = quote && quote.high > quote.low ? clamp((price - quote.low) / (quote.high - quote.low), 0, 1) : null;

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

  return (
    <div
      className={`tile-card ${live ? (up ? "tile-up" : "tile-down") : "tile-loading"} ${active ? "tile-active" : ""}`}
      style={cardToneStyle(pct, live)}
      role="button"
      tabIndex={0}
      aria-label={`${stock.name}${live ? `, ${fmtINR(price)} rupees, ${fmtPct(pct)}` : ", waiting for price"}`}
      onClick={() => onOpen(stock.symbol)}
      onPointerMove={(event) => {
        if (event.pointerType === "touch") return;
        const bounds = event.currentTarget.getBoundingClientRect();
        event.currentTarget.style.setProperty("--pointer-x", `${event.clientX - bounds.left}px`);
        event.currentTarget.style.setProperty("--pointer-y", `${event.clientY - bounds.top}px`);
      }}
      onPointerLeave={(event) => {
        event.currentTarget.style.removeProperty("--pointer-x");
        event.currentTarget.style.removeProperty("--pointer-y");
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(stock.symbol);
        }
      }}
    >
      <span className="tile-rail" aria-hidden="true" />
      {pulse > 0 && <span key={pulse} className={`tile-ping ping-${dir}`} aria-hidden="true" />}

      <div className="tile-head">
        <StockAvatar symbol={stock.symbol} />
        <div className="tile-id">
          <span className="tile-sym">{tickerOf(stock.symbol)}</span>
          <span className="tile-name">{stock.name}</span>
        </div>
        <span className="tile-badges">
          {held && <span className="dot-held" title="In your portfolio" />}
          <button
            className={`star ${starred ? "star-on" : ""}`}
            aria-label={starred ? `Remove ${stock.name} from watchlist` : `Add ${stock.name} to watchlist`}
            aria-pressed={starred}
            onClick={(e) => {
              e.stopPropagation();
              onStar(stock.symbol);
            }}
          >
            <StarIcon filled={starred} />
          </button>
        </span>
      </div>

      <div className="tile-meta">
        <span className="tag">{groupOf(stock)}</span>
        <span className={`fresh-badge ${freshness.cssClass}`} title={freshness.title}>
          {freshness.badge}
        </span>
      </div>
      <div
        className={`tile-time ${staleQuote ? "tile-time-bad" : quote?.timestampEstimated ? "tile-time-stale" : ""}`}
        title={
          quote?.timestampEstimated
            ? "The provider did not supply a valid market timestamp; this is when the backend received the quote."
            : freshness.title
        }
      >
        {quote
          ? `${quoteSourceName(quote.source, quote.exchange)} · ${quote.timestampEstimated ? "Recv " : ""}${istTimestamp(quote.ts)} IST`
          : unavailable ? "No provider quote" : "Waiting for quote"}
      </div>

      <div className="tile-mid">
        <span className="tile-price">{live ? fmtCurrency(price) : <span className="shimmer" />}</span>
        {live && (
          <span className={`pill ${up ? "pill-up" : "pill-down"}`}>
            {up ? "▲" : "▼"} {fmtPct(pct)}
          </span>
        )}
      </div>

      <div className="tile-range" title={quote ? `Today's range ${fmtCurrency(quote.low)} to ${fmtCurrency(quote.high)}` : undefined}>
        <span className="tile-range-track">
          {rangePos !== null && <span className="tile-range-dot" style={{ left: `${rangePos * 100}%` }} />}
        </span>
      </div>

      <div className="tile-bottom">
        {signal ? (
          <>
            <VerdictChip verdict={signal.verdict} prelim={signal.partial} />
            <span className="tile-metrics">
              <span title="Quant score out of 99">Q {fmtNum(signal.score)}/99</span>
              <span title="RSI (14 day)">RSI {signal.rsi !== null ? fmtNum(signal.rsi, 1) : "—"}</span>
            </span>
            <ScoreRing score={signal.score} verdict={signal.verdict} size={34} />
          </>
        ) : (
          <span className="vchip v-none">{live ? "Analysing" : ""}</span>
        )}
      </div>

      {signal && (
        <>
          <div className="catalyst-box">
            <span className="catalyst-text">{signal.catalysts[0] ?? "No standout catalyst in the current price action"}</span>
            <span
              className={`conv ${evidence === "edge" ? "conv-high" : evidence === "negative" ? "conv-bad" : ""}`}
              title="Whether the track record panel found that this kind of signal beat the market in past data"
            >
              {EVIDENCE_LABEL[evidence]}
            </span>
          </div>
          <div className="tgt-grid">
            <span className="tgt">
              <span className="tgt-l">Rule target (+8%)</span>
              <span className="txt-up">{fmtCurrency(signal.target)}</span>
            </span>
            <span className="tgt">
              <span className="tgt-l">Rule stop (−5%)</span>
              <span className="txt-down">{fmtCurrency(signal.stop)}</span>
            </span>
            {isBuy(signal.verdict) && (
              <span className="tgt">
                <span className="tgt-l">Safe qty</span>
                <span title="Includes costs, slippage allowance and a liquidity cap">
                  {fmtNum(sizePosition(riskBudget, price, signal.stop, signal.atr, quote?.volume ?? 0).qty)}
                </span>
              </span>
            )}
          </div>
        </>
      )}

      {live && (
        <div className="hold-row" onClick={(e) => e.stopPropagation()}>
          <span className="hold-info">
            Held <b>{fmtNum(heldQty)}</b>
            {heldPnlPct !== null && <span className={heldPnlPct >= 0 ? "txt-up" : "txt-down"}> {fmtPct(heldPnlPct)}</span>}
          </span>
          <span className="hold-btns">
            <span className="paper-tag" title="Paper trading: no order is sent to any broker">
              paper
            </span>
            <button className="tbtn tbtn-buy" onClick={() => onTrade(stock.symbol, 1)} aria-label={`Buy 1 share of ${stock.name}`}>
              +1 Buy
            </button>
            <button
              className="tbtn tbtn-sell"
              disabled={heldQty < 1}
              onClick={() => onTrade(stock.symbol, -1)}
              aria-label={`Sell 1 share of ${stock.name}`}
            >
              −1 Sell
            </button>
          </span>
        </div>
      )}
    </div>
  );
});

export const ListRow = memo(function ListRow({ row, unavailable, starred, held, feed, nowMs, active, onOpen, onStar }: TileProps) {
  const { stock, quote, signal } = row;
  const live = Boolean(quote);
  const up = row.pct >= 0;
  const freshness = classifyQuoteFreshness(quote, feed, nowMs, unavailable);
  return (
    <div
      className={`lrow ${active ? "lrow-active" : ""}`}
      role="button"
      tabIndex={0}
      onClick={() => onOpen(stock.symbol)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(stock.symbol);
        }
      }}
    >
      <button
        className={`star ${starred ? "star-on" : ""}`}
        aria-label={starred ? `Remove ${stock.name} from watchlist` : `Add ${stock.name} to watchlist`}
        aria-pressed={starred}
        onClick={(e) => {
          e.stopPropagation();
          onStar(stock.symbol);
        }}
      >
        <StarIcon filled={starred} />
      </button>
      <div className="lrow-id">
        <span className="lrow-sym">
          {tickerOf(stock.symbol)} {held && <span className="dot-held" title="In your portfolio" />}
        </span>
        <span className="lrow-name">{stock.name}</span>
      </div>
      <span className="lrow-sector">{stock.sector}</span>
      <span className="lrow-verdict">{signal ? <VerdictChip verdict={signal.verdict} prelim={signal.partial} /> : null}</span>
      <span className="lrow-score col-num">{signal ? <ScoreRing score={signal.score} verdict={signal.verdict} size={32} /> : null}</span>
      <span className="lrow-rsi col-num">{signal?.rsi != null ? `RSI ${fmtNum(signal.rsi, 0)}` : ""}</span>
      <span className="lrow-source-wrap" title={freshness.title}>
        <span className={`fresh-badge ${freshness.cssClass}`}>{freshness.badge}</span>
        <span className={`lrow-source num ${freshness.kind === "stale" ? "tile-time-bad" : quote?.timestampEstimated ? "tile-time-stale" : ""}`}>
          {quote ? `${quoteSourceName(quote.source, quote.exchange)} · ${istTimestamp(quote.ts)} IST` : unavailable ? "Unavailable" : "Waiting"}
        </span>
      </span>
      <span className="lrow-price col-num">{live ? fmtCurrency(row.price) : <span className="shimmer" />}</span>
      <span className={`lrow-pct col-num ${live ? (up ? "txt-up" : "txt-down") : ""}`}>{live ? fmtPct(row.pct) : ""}</span>
    </div>
  );
});
