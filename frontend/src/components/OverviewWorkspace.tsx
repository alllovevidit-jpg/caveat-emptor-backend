import { useMemo, useState } from "react";
import { INDICES } from "../data/universe";
import { useClock } from "../hooks/useClock";
import { useAnimatedNumber } from "../hooks/useMotion";
import { dirClass, dirOf, fmtCompact, fmtCrore, fmtCurrency, fmtDirPct, fmtINR, fmtNum, istTimestamp, tickerOf } from "../lib/format";
import { classifyQuoteFreshness, quoteSourceName } from "../lib/freshness";
import { EVIDENCE_LABEL } from "../lib/quant";
import type { Analytics, Evidence, FeedState, Quote, Row, WorkspaceView } from "../types/market";
import { VerdictChip } from "./BrandPrimitives";
import { Button } from "./Button";
import { PriceChart, type ChartMode } from "./PriceChart";

export function OverviewWorkspace({
  quotes,
  analytics,
  selectedIndexKey,
  onSelectIndex,
  advances,
  declines,
  unchanged,
  avg,
  total,
  growth,
  sells,
  aboveSma20,
  aboveSma50,
  smaTotal,
  nearHighs,
  nearLows,
  gainers,
  losers,
  active,
  sectors,
  evidence,
  feed,
  onOpenStock,
  onWorkbenchStock,
  onDrillSector,
  onNavigate,
}: {
  quotes: Record<string, Quote>;
  analytics: Record<string, Analytics>;
  selectedIndexKey: string;
  onSelectIndex: (key: string) => void;
  advances: number;
  declines: number;
  unchanged: number;
  avg: number | null;
  total: number;
  growth: number;
  sells: number;
  aboveSma20: number;
  aboveSma50: number;
  smaTotal: number;
  nearHighs: Row[];
  nearLows: Row[];
  gainers: Row[];
  losers: Row[];
  active: Row[];
  sectors: { name: string; avg: number | null; count: number; advPct: number }[];
  evidence: Evidence;
  feed: FeedState;
  onOpenStock: (symbol: string) => void;
  onWorkbenchStock: (symbol: string) => void;
  onDrillSector: (sector: string, target: "heatmap" | "screener") => void;
  onNavigate: (view: WorkspaceView) => void;
}) {
  const nowMs = useClock();
  const [pickedChartSpan, setChartSpan] = useState<"1d" | "1w" | "1m" | "3m" | "1y" | null>(null);
  const [showChartData, setShowChartData] = useState(false);
  const [moverTab, setMoverTab] = useState<"gainers" | "losers" | "turnover" | "extremes">("gainers");

  const idxMeta = INDICES.find((i) => i.key === selectedIndexKey) ?? INDICES[0];
  const idxQuote = quotes[idxMeta.key];
  const idxAna = analytics[idxMeta.key];
  const idxHist = useMemo(() => idxAna?.hist ?? [], [idxAna?.hist]);
  const idxOhlcHist = useMemo(() => idxAna?.ohlcHist ?? [], [idxAna?.ohlcHist]);
  const chartSpan: "1d" | "1w" | "1m" | "3m" | "1y" =
    pickedChartSpan ?? (idxHist.length >= 60 ? "3m" : idxHist.length >= 2 ? "1m" : "1d");
  const idxEffective: ChartMode = chartSpan === "1d" || idxHist.length < 2 ? "live" : "hist";
  const shownIdxHist = useMemo(() => {
    if (chartSpan === "1w") return idxHist.slice(-5);
    if (chartSpan === "1m") return idxHist.slice(-22);
    if (chartSpan === "3m") return idxHist.slice(-90);
    return idxHist.slice(-250);
  }, [idxHist, chartSpan]);
  const shownIdxOhlcHist = useMemo(() => {
    if (chartSpan === "1w") return idxOhlcHist.slice(-5);
    if (chartSpan === "1m") return idxOhlcHist.slice(-22);
    if (chartSpan === "3m") return idxOhlcHist.slice(-90);
    return idxOhlcHist.slice(-250);
  }, [idxOhlcHist, chartSpan]);
  const idxFreshness = classifyQuoteFreshness(idxQuote, feed, nowMs);

  const live = advances + declines + unchanged;
  const sum = Math.max(1, live);
  const animAdv = Math.round(useAnimatedNumber(advances));
  const animDec = Math.round(useAnimatedNumber(declines));
  const animAvg = useAnimatedNumber(avg ?? 0);

  const mood =
    live === 0
      ? "Awaiting prices"
      : advances / sum >= 0.65
        ? "Broad rally"
        : advances / sum >= 0.52
          ? "Leaning positive"
          : advances / sum >= 0.42
            ? "Mixed session"
            : advances / sum >= 0.25
              ? "Leaning negative"
              : "Broad sell-off";

  const adRatio = declines > 0 ? fmtNum(advances / declines, 2) : advances > 0 ? "∞" : "—";
  const maxSectorAbs = Math.max(1, ...sectors.map((s) => Math.abs(s.avg ?? 0)));

  const tableRows = useMemo(() => {
    if (moverTab === "gainers") return gainers;
    if (moverTab === "losers") return losers;
    if (moverTab === "turnover") return active;
    return [...nearHighs.slice(0, 4), ...nearLows.slice(0, 4)];
  }, [moverTab, gainers, losers, active, nearHighs, nearLows]);

  const quoteTs = feed.lastQuoteAt || feed.updatedAt;

  const top8Sectors = useMemo(() => sectors.slice(0, 8), [sectors]);
  const niftyQ = quotes[INDICES[0].key];
  const niftyHist = useMemo(() => (analytics[INDICES[0].key]?.hist ?? []).slice(-45), [analytics]);
  const tapeItems = useMemo(() => [...gainers.slice(0, 8), ...losers.slice(0, 8)], [gainers, losers]);

  const niftySvg = useMemo(() => {
    if (niftyHist.length < 2) return null;
    const vals = niftyHist.map((p) => p[1]);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(0.01, max - min);
    const W = 280;
    const H = 86;
    const coords = vals.map((v, i) => {
      const x = (i / (vals.length - 1)) * W;
      const y = H - 8 - ((v - min) / span) * (H - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const line = `M ${coords.join(" L ")}`;
    const area = `${line} L ${W},${H} L 0,${H} Z`;
    return { line, area, isUp: vals[vals.length - 1] >= vals[0] };
  }, [niftyHist]);

  return (
    <div className="ov-wrap">
      {/* 1. Full-Bleed Atmospheric Welcome Hero + Layered Floating Terminal Cards */}
      <section className="sd-hero" aria-label="SignalDesk welcome">
        <div className="sd-hero-copy">
          <div className="sd-hero-kicker">
            <span className={`sd-pulse-dot ${feed.marketOpen ? "sd-dot-live" : "sd-dot-eod"}`} aria-hidden="true" />
            <span>{feed.marketOpen ? "LIVE NSE INTELLIGENCE · INDIA" : "NSE END-OF-DAY & LIVE TERMINAL · INDIA"}</span>
          </div>
          <h1 className="sd-hero-h1">
            Most traders react late.
            <span className="sd-hero-em">Read the whole market first.</span>
          </h1>
          <p className="sd-hero-lead">
            SignalDesk brings live NIFTY 500 breadth, a two-level sector heatmap, 250-day candlestick charts, and
            verifiable technical signals into one calm terminal — with every quote stamped by source and age.
          </p>
          <div className="sd-hero-cta">
            <Button variant="primary" size="md" onClick={() => onNavigate("markets")}>
              Explore Markets →
            </Button>
            <Button
              variant="glass"
              size="md"
              onClick={() => document.getElementById("live-terminal")?.scrollIntoView({ behavior: "smooth" })}
              style={{ height: 42, padding: "0 20px" }}
            >
              ▶ See Live Terminal
            </Button>
          </div>
          <div className="sd-hero-trust num">
            <span>Free &amp; open · No login wall</span>
            <span>·</span>
            <span>{fmtNum(live)}/{fmtNum(total)} NIFTY 500 priced</span>
            <span>·</span>
            <span>Avg: <strong className={dirClass(dirOf(avg ?? 0))}>{avg !== null ? fmtDirPct(animAvg) : "—"}</strong></span>
            <span>·</span>
            <span>Edge: <strong>{EVIDENCE_LABEL[evidence]}</strong></span>
            <span>·</span>
            <span>{quoteTs > 0 ? `${istTimestamp(quoteTs)} IST` : "NSE Cash"}</span>
          </div>
        </div>

        {/* Layered Floating Terminal Stage */}
        <div className="sd-hero-stage" aria-label="Live market terminal preview">
          {/* Floating Top Card: Signal Pulse */}
          <div className="sd-float-card sd-float-top">
            <div className="sd-float-head">
              <span>SIGNAL PULSE</span>
              <span className="sd-float-live">● {feed.marketOpen ? "live" : "eod"}</span>
            </div>
            <div className="sd-float-rows num">
              {gainers.slice(0, 2).map((g) => (
                <button key={g.stock.symbol} type="button" className="sd-float-row" onClick={() => onOpenStock(g.stock.symbol)}>
                  <span className="pos">▲ {tickerOf(g.stock.symbol)}</span>
                  <span className="pos">{g.pct != null ? fmtDirPct(g.pct) : "—"}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Main Layered Card: Nifty 50 Chart + Sector Matrix */}
          <div className="sd-stage-main">
            <div className="sd-stage-bar">
              <div>
                <span className="sd-stage-lbl">NIFTY 50</span>
                <div className="sd-stage-px num">
                  <strong>{niftyQ ? fmtINR(niftyQ.ltp) : "—"}</strong>
                  {niftyQ && (
                    <span className={dirClass(dirOf(niftyQ.changePct))}>{fmtDirPct(niftyQ.changePct)}</span>
                  )}
                </div>
              </div>
              <button type="button" className="ov-prev-link" onClick={() => onNavigate("heatmap")}>
                Heatmap →
              </button>
            </div>

            <div className="sd-stage-split">
              <div className="sd-stage-chart">
                {niftySvg ? (
                  <svg viewBox="0 0 280 86" className="sd-stage-svg" aria-hidden="true">
                    <defs>
                      <linearGradient id="sdHeroGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={niftySvg.isUp ? "#3ddc97" : "#ff5d5d"} stopOpacity="0.32" />
                        <stop offset="100%" stopColor={niftySvg.isUp ? "#3ddc97" : "#ff5d5d"} stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path d={niftySvg.area} fill="url(#sdHeroGrad)" />
                    <path d={niftySvg.line} fill="none" stroke={niftySvg.isUp ? "#3ddc97" : "#ff5d5d"} strokeWidth="2" />
                  </svg>
                ) : (
                  <div className="muted small">Loading index curve…</div>
                )}
              </div>
              <div className="sd-stage-mini-hm">
                {top8Sectors.map((sec) => {
                  const sd = dirOf(sec.avg ?? 0);
                  return (
                    <button
                      key={sec.name}
                      type="button"
                      className={`ov-prev-sec ${sd === "up" ? "ov-prev-up" : sd === "down" ? "ov-prev-dn" : "ov-prev-fl"}`}
                      onClick={() => onDrillSector(sec.name, "heatmap")}
                    >
                      <span className="ov-prev-sec-name">{sec.name}</span>
                      <span className="ov-prev-sec-pct num">{sec.avg != null ? fmtDirPct(sec.avg) : "—"}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Floating Bottom Card: Market Breadth */}
          <div className="sd-float-card sd-float-bot">
            <div className="sd-float-head">
              <span>MARKET BREADTH</span>
              <span className="num">A/D {adRatio}</span>
            </div>
            <div className="sd-float-bar">
              <div className="sd-fb-up" style={{ width: `${(advances / sum) * 100}%` }} />
              <div className="sd-fb-dn" style={{ width: `${(declines / sum) * 100}%` }} />
            </div>
            <div className="sd-float-foot num">
              <span className="pos">▲ {fmtNum(advances)} Up</span>
              <span>{mood}</span>
              <span className="neg">▼ {fmtNum(declines)} Down</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Live Scrolling Market Tape */}
      {tapeItems.length > 0 && (
        <div className="sd-tape-wrap" aria-label="Live NIFTY 500 movers ticker">
          <div className="sd-tape-track">
            {[...tapeItems, ...tapeItems].map((item, idx) => (
              <button
                key={`${item.stock.symbol}-${idx}`}
                type="button"
                className="sd-tape-item num"
                onClick={() => onOpenStock(item.stock.symbol)}
              >
                <strong>{tickerOf(item.stock.symbol)}</strong>
                <span>{item.price != null ? fmtINR(item.price) : "—"}</span>
                <span className={dirClass(dirOf(item.pct ?? 0))}>{item.pct != null ? fmtDirPct(item.pct) : "—"}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3. Centered Editorial Feature Showcase */}
      <section className="sd-desk-sec" aria-label="One screen, the whole market">
        <div className="sd-desk-head">
          <span className="sd-desk-eyebrow">EVERYTHING A DESK HAS</span>
          <h2 className="sd-desk-h2">
            One screen. <em>The whole market.</em>
          </h2>
          <p className="sd-desk-sub">
            The breadth, charts, screener boards, and risk tools a serious research desk works from — transparent,
            browser-fast, and built on verifiable NSE data.
          </p>
        </div>

        <div className="sd-desk-grid">
          <button type="button" className="sd-desk-card" onClick={() => onNavigate("markets")}>
            <span className="sd-desk-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M3 3v18h18" />
                <path d="M7 14l4-4 4 3 5-6" />
              </svg>
            </span>
            <strong>Markets Today</strong>
            <p>7 benchmark indices with 30-day sparklines, market breadth, near-52W extremes, and unusual volume movers.</p>
            <span className="sd-desk-cta">Open Markets →</span>
          </button>

          <button type="button" className="sd-desk-card" onClick={() => onNavigate("heatmap")}>
            <span className="sd-desk-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <rect x="3" y="3" width="8" height="10" rx="1.5" />
                <rect x="13" y="3" width="8" height="6" rx="1.5" />
                <rect x="13" y="11" width="8" height="10" rx="1.5" />
                <rect x="3" y="15" width="8" height="6" rx="1.5" />
              </svg>
            </span>
            <strong>Sector Heatmap</strong>
            <p>Two-level squarified treemap of all 500 NIFTY 500 stocks grouped across 20 sectors with live recolouring.</p>
            <span className="sd-desk-cta">Open Heatmap →</span>
          </button>

          <button type="button" className="sd-desk-card" onClick={() => onNavigate("screener")}>
            <span className="sd-desk-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M4 6h16M7 12h10M10 18h4" />
              </svg>
            </span>
            <strong>Stock Screener</strong>
            <p>Rank Momentum, Volume anomaly, Relative strength, and Sector Rotation with documented formulas and saved views.</p>
            <span className="sd-desk-cta">Open Screener →</span>
          </button>

          <button type="button" className="sd-desk-card" onClick={() => onNavigate("workbench")}>
            <span className="sd-desk-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M7 4v16M7 8h3v6H7zM17 4v16M17 10h3v5h-3z" />
              </svg>
            </span>
            <strong>Chart Intelligence</strong>
            <p>250-day OHLCV candles, Key Levels, Bollinger Bands, client-side drawing tools, and multi-symbol compare.</p>
            <span className="sd-desk-cta">Open Workbench →</span>
          </button>

          <button type="button" className="sd-desk-card" onClick={() => onNavigate("research")}>
            <span className="sd-desk-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M12 3l8 4v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7l8-4z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
            </span>
            <strong>Signal Evidence</strong>
            <p>Out-of-sample backtest hit rates, drawdowns, and Sharpe ratios so you can audit every rule before trusting it.</p>
            <span className="sd-desk-cta">View Evidence →</span>
          </button>

          <button type="button" className="sd-desk-card" onClick={() => onNavigate("portfolio")}>
            <span className="sd-desk-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 3v9l6 3" />
              </svg>
            </span>
            <strong>Portfolio Risk &amp; Exposure</strong>
            <p>Browser-local paper holdings with ATR position sizing, trailing stops, and HHI sector concentration checks.</p>
            <span className="sd-desk-cta">Open Portfolio →</span>
          </button>
        </div>
      </section>

      {/* 4. Live Terminal Workspace */}
      <div id="live-terminal" className="sd-term-divider">
        <span className="section-eyebrow">LIVE TERMINAL</span>
        <span className="muted small num">
          {quoteTs > 0 ? `Updated ${istTimestamp(quoteTs)} IST · ${feed.label || feed.source}` : "NSE Cash"}
        </span>
      </div>

      {/* Compact Index Selector Strip */}
      <section className="ov-index-strip" aria-label="Benchmark indices summary">
        {INDICES.map(({ key, label }) => {
          const q = quotes[key];
          const d = dirOf(q?.changePct ?? 0);
          const f = classifyQuoteFreshness(q, feed, nowMs);
          const activeIdx = selectedIndexKey === key;
          return (
            <button
              key={key}
              type="button"
              className={`ov-idx-card ${activeIdx ? "ov-idx-card-on" : ""}`}
              onClick={() => onSelectIndex(key)}
              aria-pressed={activeIdx}
            >
              <div className="ov-idx-top">
                <span className="ov-idx-name">{label}</span>
                <span className={`fresh-dot-sm ${f.kind}`} title={f.badge} aria-hidden="true" />
              </div>
              <div className="ov-idx-price num">{q ? fmtINR(q.ltp) : "—"}</div>
              <div className="ov-idx-delta num">
                {q ? (
                  <>
                    <span className={dirClass(d)}>{fmtDirPct(q.changePct)}</span>
                    <span className="muted">
                      {" "}
                      ({q.change >= 0 ? "+" : "−"}
                      {fmtNum(Math.abs(q.change), 1)})
                    </span>
                  </>
                ) : (
                  <span className="muted">Waiting</span>
                )}
              </div>
            </button>
          );
        })}
      </section>

      {/* Primary 12-Col Analytical Row: 8-Col Main Index Chart + 4-Col Market Breadth */}
      <section className="ov-main-grid" aria-label="Index chart and market breadth">
        <article className="panel ov-chart-panel">
          <div className="ov-panel-head">
            <div className="ov-chart-id">
              <div className="ov-chart-title-row">
                <h2>{idxMeta.label}</h2>
                <span className={`fresh-badge ${idxFreshness.cssClass}`} title={idxFreshness.title}>
                  {idxFreshness.badge}
                </span>
                {idxQuote && (
                  <span className="muted small num">
                    {quoteSourceName(idxQuote.source, idxQuote.exchange)} · {istTimestamp(idxQuote.ts)} IST
                  </span>
                )}
              </div>
              <div className="ov-chart-quote num">
                <strong className="ov-chart-ltp">{idxQuote ? fmtINR(idxQuote.ltp) : "—"}</strong>
                {idxQuote && (
                  <span className={`chg ${dirClass(dirOf(idxQuote.changePct))}`}>
                    {fmtDirPct(idxQuote.changePct)} ({idxQuote.change >= 0 ? "+" : "−"}
                    {fmtINR(Math.abs(idxQuote.change))})
                  </span>
                )}
              </div>
            </div>

            <div className="ov-chart-tools">
              <div className="seg seg-small" role="group" aria-label="Index chart timeframe">
                {(["1d", "1w", "1m", "3m", "1y"] as const).map((sp) => {
                  const disabled = sp !== "1d" && idxHist.length < 2;
                  const pressed = sp === "1d" ? idxEffective === "live" : idxEffective === "hist" && chartSpan === sp;
                  return (
                    <button
                      key={sp}
                      type="button"
                      className={pressed ? "seg-on" : ""}
                      aria-pressed={pressed}
                      disabled={disabled}
                      title={disabled ? "Needs daily history" : undefined}
                      onClick={() => setChartSpan(sp)}
                    >
                      {sp.toUpperCase()}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="btn btn-ghost chart-data-btn"
                aria-expanded={showChartData}
                onClick={() => setShowChartData((v) => !v)}
              >
                {showChartData ? "Hide Data" : "Data Table"}
              </button>
            </div>
          </div>

          <div className="ov-chart-stage">
            <PriceChart
              symbolKey={idxMeta.key}
              stockName={idxMeta.label}
              rangeLabel={chartSpan === "1d" ? "live session" : chartSpan === "1w" ? "1 week" : chartSpan === "1m" ? "1 month" : chartSpan === "3m" ? "3 months" : "1 year"}
              mode={idxEffective}
              hist={shownIdxHist}
              ohlcHist={shownIdxOhlcHist}
              totalHistCount={idxHist.length}
              stop={null}
              sma20={idxAna?.sma20 ?? null}
              sma50={idxAna?.sma50 ?? null}
              atr={idxAna?.atr ?? null}
              showData={showChartData}
              quote={idxQuote}
              marketOpen={feed.marketOpen}
              feedNote={feed.note || feed.detail}
            />
          </div>

          {idxQuote && (
            <div className="ov-chart-foot num">
              <span>Open {fmtINR(idxQuote.open)}</span>
              <span>High {fmtINR(idxQuote.high)}</span>
              <span>Low {fmtINR(idxQuote.low)}</span>
              <span>Prev Close {fmtINR(idxQuote.prevClose)}</span>
              {idxAna?.rsi != null && <span>RSI(14) {fmtNum(idxAna.rsi, 1)}</span>}
              {idxAna?.vol != null && <span>Ann. Vol {fmtNum(idxAna.vol, 1)}%</span>}
            </div>
          )}
        </article>

        <article className="panel ov-breadth-panel">
          <div className="ov-panel-head">
            <div>
              <span className="section-eyebrow">MARKET BREADTH</span>
              <h2 className="panel-title">
                {live > 0 ? `${fmtNum(advances)} of ${fmtNum(live)} stocks are up` : "NIFTY 500 Breadth"}
              </h2>
            </div>
            <button type="button" className="link small" onClick={() => onNavigate("research")}>
              How is this calculated?
            </button>
          </div>

          <div
            className="breadth-bar"
            role="img"
            aria-label={`Advancers ${advances}, Unchanged ${unchanged}, Decliners ${declines}`}
          >
            <div className="breadth-adv" style={{ width: `${(advances / sum) * 100}%` }} />
            <div className="breadth-unch" style={{ width: `${(unchanged / sum) * 100}%` }} />
            <div className="breadth-dec" style={{ width: `${(declines / sum) * 100}%` }} />
          </div>

          <div className="muted small num" style={{ marginBottom: 8 }}>
            Advancers {fmtNum(animAdv)} · Decliners {fmtNum(animDec)} · Unchanged {fmtNum(unchanged)}
            {quoteTs > 0 ? ` · As of ${istTimestamp(quoteTs)} IST · Source ${feed.label || feed.source}` : ""}
          </div>

          <div className="ov-breadth-rows num">
            <div className="ov-b-row">
              <span className="txt-up">▲ Advancing</span>
              <strong>
                {fmtNum(animAdv)} <span className="muted">({fmtNum((advances / sum) * 100, 1)}%)</span>
              </strong>
            </div>
            <div className="ov-b-row">
              <span className="txt-flat">– Unchanged</span>
              <strong>{fmtNum(unchanged)}</strong>
            </div>
            <div className="ov-b-row">
              <span className="txt-down">▼ Declining</span>
              <strong>
                {fmtNum(animDec)} <span className="muted">({fmtNum((declines / sum) * 100, 1)}%)</span>
              </strong>
            </div>
          </div>

          <div className="ov-breadth-grid num">
            <div className="ov-b-cell">
              <span>A/D Ratio</span>
              <strong>{adRatio}</strong>
            </div>
            <div className="ov-b-cell">
              <span>Above SMA20</span>
              <strong>{smaTotal > 0 ? `${fmtNum((aboveSma20 / smaTotal) * 100, 0)}%` : "—"}</strong>
            </div>
            <div className="ov-b-cell">
              <span>Above SMA50</span>
              <strong>{smaTotal > 0 ? `${fmtNum((aboveSma50 / smaTotal) * 100, 0)}%` : "—"}</strong>
            </div>
            <div className="ov-b-cell">
              <span>52W H / L</span>
              <strong>
                <span className="txt-up">{nearHighs.length}</span> / <span className="txt-down">{nearLows.length}</span>
              </strong>
            </div>
            <button type="button" className="ov-b-cell ov-b-btn" onClick={() => onNavigate("screener")}>
              <span>Buy Setups</span>
              <strong className="txt-up">{fmtNum(growth)} →</strong>
            </button>
            <button type="button" className="ov-b-cell ov-b-btn" onClick={() => onNavigate("screener")}>
              <span>Sell Alerts</span>
              <strong className="txt-down">{fmtNum(sells)} →</strong>
            </button>
          </div>
        </article>
      </section>

      {/* Bottom 12-Col Split: 5-Col Sector Performance + 7-Col Compact Movers Table */}
      <section className="ov-bottom-grid" aria-label="Sector rotation and session movers">
        <article className="panel ov-sectors-panel">
          <div className="ov-panel-head">
            <div>
              <span className="section-eyebrow">SECTOR ROTATION</span>
              <h2 className="panel-title">NIFTY 500 Sectors</h2>
            </div>
            <button type="button" className="link small" onClick={() => onNavigate("heatmap")}>
              Heatmap →
            </button>
          </div>
          <ul className="sbars">
            {sectors.map((s) => {
              const d = s.avg === null ? "flat" : dirOf(s.avg);
              return (
                <li key={s.name}>
                  <button
                    type="button"
                    className="sbar"
                    onClick={() => onDrillSector(s.name, "screener")}
                    title={`${s.name}: ${s.count} constituents, ${s.advPct.toFixed(0)}% advancing — filter in Screener`}
                  >
                    <span className="sbar-name">{s.name}</span>
                    <span className="sbar-track">
                      <span className="sbar-mid" />
                      {s.avg !== null && (
                        <span
                          className={`sbar-fill sbar-${d}`}
                          style={
                            s.avg >= 0
                              ? { left: "50%", width: `${(s.avg / maxSectorAbs) * 50}%` }
                              : { right: "50%", width: `${(-s.avg / maxSectorAbs) * 50}%` }
                          }
                        />
                      )}
                    </span>
                    <span className={`sbar-val num ${s.avg === null ? "" : dirClass(d)}`}>
                      {s.avg === null ? "—" : fmtDirPct(s.avg)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </article>

        <article className="panel ov-movers-panel">
          <div className="ov-panel-head">
            <div>
              <span className="section-eyebrow">MARKET MOVERS</span>
              <h2 className="panel-title">Session Activity Table</h2>
            </div>
            <div className="seg seg-small" role="tablist" aria-label="Mover categories">
              {(
                [
                  ["gainers", "Gainers"],
                  ["losers", "Losers"],
                  ["turnover", "Turnover"],
                  ["extremes", `52W (${nearHighs.length + nearLows.length})`],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={moverTab === id}
                  className={moverTab === id ? "seg-on" : ""}
                  onClick={() => setMoverTab(id)}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="ov-table-wrap">
            <table className="tr-table ov-table">
              <thead>
                <tr>
                  <th scope="col">Instrument</th>
                  <th scope="col">Sector</th>
                  <th scope="col" className="col-num">
                    Last
                  </th>
                  <th scope="col" className="col-num">
                    Change
                  </th>
                  <th scope="col" className="col-num">
                    {moverTab === "turnover" ? "Turnover" : "Volume"}
                  </th>
                  <th scope="col">Signal</th>
                  <th scope="col" className="col-num">
                    Research
                  </th>
                </tr>
              </thead>
              <tbody>
                {tableRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="muted small">
                      Waiting for live or last-session market quotes.
                    </td>
                  </tr>
                ) : (
                  tableRows.map((r) => {
                    const d = dirOf(r.pct);
                    return (
                      <tr key={r.stock.symbol} className="ov-table-row">
                        <td>
                          <button type="button" className="ov-sym-btn" onClick={() => onOpenStock(r.stock.symbol)}>
                            <strong>{tickerOf(r.stock.symbol)}</strong>
                            <span>{r.stock.name}</span>
                          </button>
                        </td>
                        <td className="muted small">{r.stock.sector}</td>
                        <td className="col-num num">{r.quote ? fmtCurrency(r.price) : "—"}</td>
                        <td className={`col-num num ${dirClass(d)}`}>{r.quote ? fmtDirPct(r.pct) : "—"}</td>
                        <td className="col-num num muted">
                          {r.quote
                            ? moverTab === "turnover"
                              ? fmtCrore(r.price * r.quote.volume)
                              : fmtCompact(r.quote.volume)
                            : "—"}
                        </td>
                        <td>{r.signal ? <VerdictChip verdict={r.signal.verdict} /> : <span className="muted small">—</span>}</td>
                        <td className="col-num">
                          <button
                            type="button"
                            className="link small"
                            onClick={() => onWorkbenchStock(r.stock.symbol)}
                            title="Open in full-screen Stock Workbench"
                          >
                            Chart ↗
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </article>
      </section>
    </div>
  );
}
