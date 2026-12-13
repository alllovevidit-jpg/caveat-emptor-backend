import type React from "react";
import { useAnimatedNumber } from "../hooks/useMotion";
import { dirClass, dirOf, fmtDirPct, fmtNum, istTimestamp } from "../lib/format";
import { EVIDENCE_LABEL } from "../lib/quant";
import type { Evidence, FeedState } from "../types/market";

export function MarketPulse({
  advances,
  declines,
  unchanged,
  avg,
  total,
  growth,
  sells,
  scored,
  evidence,
  feed,
  onNavigateMarket,
}: {
  advances: number;
  declines: number;
  unchanged: number;
  avg: number | null;
  total: number;
  growth: number;
  sells: number;
  scored: number;
  evidence: Evidence;
  feed: FeedState;
  onNavigateMarket?: (e: React.MouseEvent<HTMLAnchorElement>, id: string) => void;
}) {
  const live = advances + declines + unchanged;
  const sum = Math.max(1, live);

  const animLive = Math.round(useAnimatedNumber(live));
  const animAdv = Math.round(useAnimatedNumber(advances));
  const animDec = Math.round(useAnimatedNumber(declines));
  const animGrowth = Math.round(useAnimatedNumber(growth));
  const animSells = Math.round(useAnimatedNumber(sells));
  const animScored = Math.round(useAnimatedNumber(scored));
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
  const freshnessFootnote = !feed.marketOpen
    ? quoteTs > 0
      ? `last session close (${istTimestamp(quoteTs)} IST)`
      : "market closed"
    : feed.freshness === "stale"
      ? "stale quotes (refresh failing)"
      : feed.delayed
        ? "delayed quotes (Yahoo fallback)"
        : feed.source === "fyers"
          ? "Fyers live + polled"
          : "NSE polled near real-time";

  const advPct = fmtNum((advances / sum) * 100, 1);
  const decPct = fmtNum((declines / sum) * 100, 1);

  return (
    <section className="pulse reveal" id="market-overview" aria-label="Market breadth">
      <div className="pulse-main">
        <div className="hero-copy">
          <div className="pulse-kicker">
            <span className={`hero-kicker-dot ${!feed.marketOpen ? "dot-closed" : feed.freshness === "stale" ? "dot-stale" : ""}`} />
            SIGNALDESK <span>·</span> INDIA EQUITIES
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
            <span className="hero-footnote">
              Research only · {EVIDENCE_LABEL[evidence]} · {freshnessFootnote}
            </span>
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
          <span className="muted small">
            {live > 0 ? `${advPct}% advancing vs ${decPct}% declining` : "Connecting to quote feed"}
          </span>
          <div className="hero-reading-rule" />
          <div className="hero-average">
            <span className="muted small">Universe average move</span>
            <span className={`pulse-avg-val ${avg === null ? "" : dirClass(dirOf(avg))}`}>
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
          <b>{fmtNum(animAdv)}</b> advancing
        </span>
        <span className="pulse-stat txt-down">
          <b>{fmtNum(animDec)}</b> declining
        </span>
        <span className="pulse-sep" aria-hidden="true" />
        <span className="pulse-stat txt-cyan">
          <b>{fmtNum(animGrowth)}</b> momentum setups
        </span>
        <span className="pulse-stat txt-down">
          <b>{fmtNum(animSells)}</b> sell alerts
        </span>
        <span className="pulse-stat muted">
          <b>{fmtNum(animScored)}</b> scored
        </span>
      </div>
      <p className="hero-methodology">
        Rule-based technical scores reflect recent price action, not predictions. Review the Signal Track Record before relying on any label.
      </p>
    </section>
  );
}
