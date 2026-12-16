import type React from "react";
import { useAnimatedNumber } from "../hooks/useMotion";
import { dirClass, dirOf, fmtDirPct, fmtNum, istTimestamp } from "../lib/format";
import type { Evidence, FeedState } from "../types/market";

export function MarketPulse({
  advances,
  declines,
  unchanged,
  avg,
  total,
  growth,
  aboveSma20 = 0,
  aboveSma50 = 0,
  smaTotal = 0,
  highs52 = 0,
  lows52 = 0,
  feed,
  onNavigateMarket,
}: {
  advances: number;
  declines: number;
  unchanged: number;
  avg: number | null;
  total: number;
  growth: number;
  aboveSma20?: number;
  aboveSma50?: number;
  smaTotal?: number;
  highs52?: number;
  lows52?: number;
  sells?: number;
  scored?: number;
  evidence?: Evidence;
  feed: FeedState;
  onNavigateMarket?: (e: React.MouseEvent<HTMLAnchorElement>, id: string) => void;
}) {
  const live = advances + declines + unchanged;
  const sum = Math.max(1, live);

  const animLive = Math.round(useAnimatedNumber(live));
  const animAdv = Math.round(useAnimatedNumber(advances));
  const animDec = Math.round(useAnimatedNumber(declines));
  const animGrowth = Math.round(useAnimatedNumber(growth));
  const animAvg = useAnimatedNumber(avg ?? 0);

  const mood =
    live === 0
      ? "Waiting for prices"
      : advances / sum >= 0.65
        ? "Broad rally"
        : advances / sum >= 0.52
          ? "Leaning positive"
          : advances / sum >= 0.4
            ? "Mixed session"
            : advances / sum >= 0.25
              ? "Leaning negative"
              : "Broad sell-off";

  const breadthLabel = !feed.marketOpen
    ? "LAST SESSION BREADTH · CLOSED"
    : feed.freshness === "stale"
      ? "SESSION BREADTH · STALE"
      : feed.delayed
        ? "SESSION BREADTH · DELAYED"
        : "SESSION BREADTH · LIVE";

  const quoteTs = feed.lastQuoteAt || feed.updatedAt;
  const sourceShort = feed.source === "fyers" ? "Fyers" : feed.source === "yahoo" ? "Yahoo" : feed.source === "nse" ? "NSE" : "Feed";
  const readingAsOf = quoteTs > 0 ? `as of ${istTimestamp(quoteTs)} IST · ${sourceShort}` : "awaiting feed";

  const advPct = fmtNum((advances / sum) * 100, 1);
  const decPct = fmtNum((declines / sum) * 100, 1);
  const avgDir = avg === null ? "flat" : dirOf(avg);

  const breadthCaption =
    live > 0
      ? `${fmtNum(advances)} of ${fmtNum(live)} priced stocks are up today`
      : `Waiting for quotes across ${fmtNum(total)} stocks`;

  return (
    <section className="pulse reveal" id="market-overview" aria-label="Market breadth">
      <div className="pulse-main">
        <div className="hero-copy">
          <div className="pulse-kicker">
            <span className={`hero-kicker-dot ${!feed.marketOpen ? "dot-closed" : feed.freshness === "stale" ? "dot-stale" : ""}`} />
            CAVEAT EMPTOR · INDIA EQUITIES
          </div>
          <h1 className="hero-title">
            Read the market.
            <br />
            <span>See the context.</span>
          </h1>
          <p className="hero-description">
            NIFTY 500 breadth, rule-based technical signals, and portfolio risk diagnostics—grounded in the source and IST timestamp
            shown on every quote.
          </p>
          <div className="hero-actions">
            <a
              className="btn btn-primary"
              href="#market-board"
              onClick={onNavigateMarket ? (e) => onNavigateMarket(e, "market-board") : undefined}
            >
              Explore NIFTY 500 <span aria-hidden="true">↓</span>
            </a>
            <a
              className="btn btn-ghost"
              href="#data-methodology"
              onClick={onNavigateMarket ? (e) => onNavigateMarket(e, "data-methodology") : undefined}
            >
              How is this calculated?
            </a>
          </div>
        </div>

        <div className="hero-reading">
          <div className="hero-reading-top">
            <span className="hero-reading-label">{breadthLabel}</span>
            <span className="hero-reading-count">
              {fmtNum(animLive)} / {fmtNum(total)}
            </span>
          </div>
          <div className="pulse-mood">{mood}</div>
          <span className="muted small num">
            {live > 0 ? `${advPct}% advancing · ${decPct}% declining` : "Connecting to quote feed"}
          </span>
          <div className="hero-reading-rule" />
          <div className="hero-average">
            <span className="hero-reading-asof">{readingAsOf}</span>
            <span className={`pulse-avg-val ${avg === null ? "" : dirClass(avgDir)}`}>
              {avg === null ? "—" : fmtDirPct(animAvg)}
            </span>
          </div>
        </div>
      </div>

      <div
        className="breadth-bar"
        role="img"
        aria-label={`${advances} advancing, ${unchanged} unchanged, ${declines} declining`}
        title={`Advancing ${advances} (${advPct}%) · Unchanged ${unchanged} · Declining ${declines} (${decPct}%)`}
      >
        <div className="breadth-adv" style={{ width: `${(advances / sum) * 100}%` }} />
        <div className="breadth-unch" style={{ width: `${(unchanged / sum) * 100}%` }} />
        <div className="breadth-dec" style={{ width: `${(declines / sum) * 100}%` }} />
      </div>

      <div className="pulse-stats">
        <span className="pulse-stat txt-up">
          <span aria-hidden="true">▲ </span>
          <b>{fmtNum(animAdv)}</b> advancing
        </span>
        <span className="pulse-stat txt-flat">
          <span aria-hidden="true">– </span>
          <b>{fmtNum(unchanged)}</b> unchanged
        </span>
        <span className="pulse-stat txt-down">
          <span aria-hidden="true">▼ </span>
          <b>{fmtNum(animDec)}</b> declining
        </span>
        <span className="pulse-sep" aria-hidden="true" />
        <span className="pulse-stat txt-cyan">
          <b>{fmtNum(animGrowth)}</b> momentum setups
        </span>
      </div>
      <p className="hero-methodology num">{breadthCaption}</p>
      {live > 0 && (
        <div className="participation-grid" aria-label="Market participation metrics">
          <div className="part-item">
            <span className="part-label">A/D Ratio</span>
            <span className="part-val">{declines > 0 ? fmtNum(advances / declines, 2) : advances > 0 ? "∞" : "—"}</span>
          </div>
          <div className="part-item">
            <span className="part-label">Above SMA20</span>
            <span className="part-val">{smaTotal > 0 ? `${fmtNum((aboveSma20 / smaTotal) * 100, 0)}%` : "—"}</span>
          </div>
          <div className="part-item">
            <span className="part-label">Above SMA50</span>
            <span className="part-val">{smaTotal > 0 ? `${fmtNum((aboveSma50 / smaTotal) * 100, 0)}%` : "—"}</span>
          </div>
          <div className="part-item">
            <span className="part-label">52W High / Low</span>
            <span className="part-val">
              {fmtNum(highs52)} / {fmtNum(lows52)}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
