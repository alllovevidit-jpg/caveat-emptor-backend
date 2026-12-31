import { useEffect, useMemo, useRef, useState } from "react";
import { groupOf } from "../data/universe";
import { useClock } from "../hooks/useClock";
import { useNews } from "../hooks/useMarketSocket";
import { useDialogFocus } from "../hooks/useMotion";
import { dirClass, dirOf, fmtCompact, fmtCurrency, fmtDirCurrency, fmtDirPct, fmtINR, fmtNum, istClock, tickerOf, timeAgo } from "../lib/format";
import { LivePrice } from "./LivePrice";
import { classifyQuoteFreshness, quoteSourceName } from "../lib/freshness";
import { clamp, COST_PCT, isBuy, sizePosition } from "../lib/quant";
import { computeStockScorecard } from "../lib/marketMood";
import { triggerHaptic } from "../lib/haptics";
import type { Analytics, FeedState, PortfolioRow, Quote, Row, Signal, Stock } from "../types/market";
import { ScoreRing, StarIcon, Stat, VerdictChip } from "./BrandPrimitives";
import { Button, ExternalLink } from "./Button";
import { PanelErrorBoundary } from "./PanelErrorBoundary";
import { PriceChart, type ChartMode } from "./PriceChart";
import { StockScorecard } from "./StockScorecard";

function RsiGauge({ rsi }: { rsi: number }) {
  return (
    <div className="gauge">
      <div className="gauge-track">
        <span className="gauge-zone gauge-low" />
        <span className="gauge-zone gauge-high" />
        <span className="gauge-dot" style={{ left: `${clamp(rsi, 0, 100)}%` }} />
      </div>
      <div className="gauge-scale">
        <span>Oversold 30</span>
        <span>Overbought 70</span>
      </div>
    </div>
  );
}

function NewsList({ symbol, name }: { symbol: string; name: string }) {
  const { items, loading, error } = useNews(symbol, name);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <section className="news">
      <div className="holding-title">Latest headlines</div>
      {loading && <div className="muted small">Loading headlines...</div>}
      {!loading && items.length === 0 && (
        <div className="muted small">{error ? `Headlines unavailable: ${error}` : "No recent headlines found."}</div>
      )}
      <ul className="news-list">
        {items.map((n) => (
          <li key={n.url}>
            <ExternalLink href={n.url}>{n.title}</ExternalLink>
            <span className="muted small">
              {n.source}
              {n.ts ? ` · ${timeAgo(n.ts, now)}` : ""}
            </span>
          </li>
        ))}
      </ul>
      <p className="muted small">Headlines are shown as published by their sources. Caveat Emptor does not score or filter news sentiment.</p>
    </section>
  );
}

export interface DrawerProps {
  stock: Stock;
  quote: Quote | undefined;
  ana: Analytics | undefined;
  signal: Signal | null;
  row: PortfolioRow | undefined;
  starred: boolean;
  feed: FeedState;
  index: number;
  count: number;
  riskBudget: number;
  setRiskBudget: (n: number) => void;
  onClose: () => void;
  onStep: (delta: number) => void;
  onStar: (symbol: string) => void;
  onPortfolio: () => void;
  onEnsureHistory?: (symbol: string) => Promise<void>;
  onOpenWorkbench?: (symbol: string) => void;
  sectorAvgPct?: number | null;
}

export function StockDrawer({
  stock,
  quote,
  ana,
  signal,
  row,
  starred,
  feed,
  index,
  count,
  riskBudget,
  setRiskBudget,
  onClose,
  onStep,
  onStar,
  onPortfolio,
  onEnsureHistory,
  onOpenWorkbench,
  sectorAvgPct = null,
}: DrawerProps) {
  const nowMs = useClock();
  const drawerRef = useRef<HTMLElement | null>(null);
  useDialogFocus(drawerRef, true);

  // Phase 5: Native swipe-down-to-dismiss bottom sheet physics on mobile
  const dragStartY = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const onGrabStart = (e: React.TouchEvent<HTMLDivElement>) => {
    dragStartY.current = e.touches[0]?.clientY ?? null;
    setIsDragging(true);
  };
  const onGrabMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (dragStartY.current == null) return;
    const dy = (e.touches[0]?.clientY ?? 0) - dragStartY.current;
    if (dy > 0) {
      // Gentle rubber-band damping past 160px
      setDragY(dy < 160 ? dy : 160 + (dy - 160) * 0.3);
    }
  };
  const onGrabEnd = () => {
    if (dragStartY.current == null) return;
    if (dragY > 92) {
      triggerHaptic("light");
      onClose();
    }
    dragStartY.current = null;
    setIsDragging(false);
    setDragY(0);
  };

  const live = Boolean(quote);
  const dir = dirOf(quote?.changePct ?? 0);
  const hist = useMemo(() => ana?.hist ?? [], [ana?.hist]);
  const ohlcHist = useMemo(() => ana?.ohlcHist ?? [], [ana?.ohlcHist]);
  const [histLoading, setHistLoading] = useState(false);
  const [histError, setHistError] = useState<string | null>(null);
  const [histRetryKey, setHistRetryKey] = useState(0);

  useEffect(() => {
    if (!onEnsureHistory || (hist.length >= 2 && ohlcHist.length >= 2)) return;
    let alive = true;
    let retryTimer: number | undefined;
    const attempt = (allowRetry: boolean) => {
      if (!alive) return;
      setHistLoading(true);
      setHistError(null);
      onEnsureHistory(stock.symbol)
        .catch((e: unknown) => {
          if (!alive) return;
          setHistError(e instanceof Error ? e.message : "Could not load chart history.");
          if (allowRetry) {
            retryTimer = window.setTimeout(() => attempt(false), 4000);
          }
        })
        .finally(() => {
          if (alive) setHistLoading(false);
        });
    };
    const id = window.setTimeout(() => attempt(true), 0);
    return () => {
      alive = false;
      window.clearTimeout(id);
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [stock.symbol, hist.length, ohlcHist.length, onEnsureHistory, histRetryKey]);

  type Range = "1d" | "1w" | "1m" | "3m";
  const [picked, setSpan] = useState<Range | null>(null);
  const [showData, setShowData] = useState(false);
  const span: Range = picked ?? (hist.length >= 60 ? "3m" : hist.length >= 2 ? "1m" : "1d");
  const shownHist = useMemo(() => {
    if (span === "1d") return hist;
    if (span === "1w") return hist.slice(-5);
    if (span === "1m") return hist.slice(-22);
    return hist.slice(-90);
  }, [hist, span]);
  const shownOhlcHist = useMemo(() => {
    if (span === "1d") return ohlcHist;
    if (span === "1w") return ohlcHist.slice(-5);
    if (span === "1m") return ohlcHist.slice(-22);
    return ohlcHist.slice(-90);
  }, [ohlcHist, span]);
  const effective: ChartMode = span === "1d" || hist.length < 2 ? "live" : "hist";
  const rangeLabel =
    effective === "live" ? "live session" : span === "1w" ? "1 week" : span === "1m" ? "1 month" : "3 months";
  const stopLevel = row ? row.stopPrice : signal?.stop ?? null;

  const range = quote && quote.high > quote.low ? (quote.ltp - quote.low) / (quote.high - quote.low) : 0.5;
  const prevMark =
    quote && quote.high > quote.low ? Math.min(1, Math.max(0, (quote.prevClose - quote.low) / (quote.high - quote.low))) : null;

  const sizing = signal && quote ? sizePosition(riskBudget, quote.ltp, signal.stop, signal.atr, quote.volume) : null;
  const drawerFresh = classifyQuoteFreshness(quote, feed, nowMs);
  const scorecard = useMemo(() => {
    const pseudoRow: Row = {
      stock,
      quote,
      price: quote?.ltp ?? 0,
      pct: quote?.changePct ?? 0,
      signal,
    };
    return computeStockScorecard(pseudoRow, ana, sectorAvgPct);
  }, [stock, quote, signal, ana, sectorAvgPct]);

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside
        ref={drawerRef}
        tabIndex={-1}
        className={`drawer${isDragging ? " is-dragging" : ""}`}
        style={dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-stock-title"
      >
        <div
          className="ce-sheet-grab-zone"
          onTouchStart={onGrabStart}
          onTouchMove={onGrabMove}
          onTouchEnd={onGrabEnd}
          onTouchCancel={onGrabEnd}
          aria-hidden="true"
        >
          <span className="ce-sheet-grab-pill" />
        </div>
        <div className="drawer-bar">
          <div className="drawer-nav">
            <Button variant="icon" size="sm" onClick={() => onStep(-1)} aria-label="Previous stock" title="Previous stock (←)">
              ←
            </Button>
            <span className="muted small">
              {index + 1} of {count}
            </span>
            <Button variant="icon" size="sm" onClick={() => onStep(1)} aria-label="Next stock" title="Next stock (→)">
              →
            </Button>
          </div>
          <Button variant="icon" size="sm" onClick={onClose} aria-label="Close details" title="Close details (Esc)">
            ✕
          </Button>
        </div>

        <div className="drawer-body">
          <div className="drawer-title">
            <div>
              <h2 id="drawer-stock-title" className="drawer-sym">{tickerOf(stock.symbol)}</h2>
              <div className="muted">
                {stock.name} <span className="tag">{groupOf(stock)}</span>
              </div>
            </div>
          </div>

          {/* 1. Price + Change */}
          <div className="drawer-price-row">
            <span className="drawer-price">{live ? <LivePrice value={quote!.ltp} prefix="₹" roll /> : <span className="shimmer shimmer-lg" />}</span>
            {live && (
              <span className={`chg ${dirClass(dir)}`}>
                {fmtDirCurrency(quote!.change)} ({fmtDirPct(quote!.changePct)})
              </span>
            )}
          </div>
          <div className="muted small drawer-asof">
            {live ? (
              <>
                <span className={`fresh-badge ${drawerFresh.cssClass}`} style={{ marginRight: 8 }} title={drawerFresh.title}>
                  {drawerFresh.badge}
                </span>
                {`${quoteSourceName(quote!.source, quote!.exchange)} · ${quote!.timestampEstimated ? "Received" : "Quote as of"} ${istClock(quote!.ts)} IST${
                  quote!.timestampEstimated ? " (provider timestamp unavailable)" : ""
                }`}
              </>
            ) : (
              "Waiting for the first price from the backend."
            )}
          </div>

          <div className="drawer-actions-row">
            <Button variant="primary" size="sm" onClick={onPortfolio}>
              Add to paper portfolio
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className={starred ? "btn-on" : ""}
              onClick={() => onStar(stock.symbol)}
              aria-pressed={starred}
              icon={<StarIcon filled={starred} size={16} />}
            >
              {starred ? "Starred" : "Star"}
            </Button>
            {onOpenWorkbench && (
              <Button variant="tonal" size="sm" onClick={() => onOpenWorkbench(stock.symbol)}>
                Workbench
              </Button>
            )}
          </div>

          {/* 2. Chart */}
          <div className="chart-controls-row">
            <div
              className="seg seg-small"
              role="group"
              aria-label="Chart range"
              onKeyDown={(e) => {
                const order: Range[] = hist.length >= 2 ? ["1d", "1w", "1m", "3m"] : ["1d"];
                const curIdx = order.indexOf(span);
                if (e.key === "ArrowRight" && order.length > 1) {
                  e.preventDefault();
                  setSpan(order[(curIdx + 1) % order.length]);
                } else if (e.key === "ArrowLeft" && order.length > 1) {
                  e.preventDefault();
                  setSpan(order[(curIdx - 1 + order.length) % order.length]);
                }
              }}
            >
              {(["1d", "1w", "1m", "3m"] as const).map((sp) => {
                const disabled = sp !== "1d" && hist.length < 2;
                const pressed = sp === "1d" ? effective === "live" : effective === "hist" && span === sp;
                return (
                  <button
                    key={sp}
                    type="button"
                    className={pressed ? "seg-on" : ""}
                    aria-pressed={pressed}
                    disabled={disabled}
                    onClick={() => setSpan(sp)}
                    title={disabled ? "Needs daily history" : sp === "1d" ? "Live ticks since this page opened" : `${sp.toUpperCase()} daily closes`}
                  >
                    {sp.toUpperCase()}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="btn btn-ghost chart-data-btn"
              aria-expanded={showData}
              onClick={() => setShowData((v) => !v)}
            >
              {showData ? "Hide data" : "View data"}
            </button>
          </div>
          <PriceChart
            symbolKey={stock.symbol}
            stockName={stock.name}
            rangeLabel={rangeLabel}
            mode={effective}
            hist={shownHist}
            ohlcHist={shownOhlcHist}
            totalHistCount={hist.length}
            stop={stopLevel}
            stopLabel={row ? "Trailing stop (3.5%)" : "Suggested stop (−5%)"}
            target={signal?.target ?? null}
            sma20={ana?.sma20 ?? null}
            sma50={ana?.sma50 ?? null}
            showData={showData}
            loading={histLoading}
            error={effective === "hist" ? histError : null}
            onRetry={() => setHistRetryKey((n) => n + 1)}
            quote={quote}
            marketOpen={feed.marketOpen}
            feedNote={feed.note || feed.detail}
          />
          {effective === "hist" && hist.length > 0 && hist.length < 20 && (
            <p className="muted small chart-note">Not enough history yet (needs 20 daily candles).</p>
          )}
          <p className="muted small chart-note">
            {stopLevel !== null
              ? row
                ? `Dashed stop line: your 3.5% trailing stop at ${fmtCurrency(stopLevel)}.`
                : `Dashed stop line: suggested stop at ${fmtCurrency(stopLevel)}, ${signal?.stopBasis}.`
              : "A stop-loss line appears once price history is loaded."}
            {!feed.marketOpen && hist.length >= 2 && effective === "hist"
              ? " The market is closed. Showing the last 3 months of daily closes."
              : effective === "live" && live && !feed.marketOpen
                ? " The market is closed, so intraday ticks begin after 09:15 IST."
                : ""}
          </p>

          {live && <StockScorecard ticker={tickerOf(stock.symbol)} card={scorecard} />}

          {live && (
            <div className="drawer-context" aria-label="Contextual research notes">
              <div className="drawer-context-head">
                <span>Contextual Research</span>
                <span className="muted">{groupOf(stock)}</span>
              </div>
              <ul className="drawer-context-list">
                {sectorAvgPct != null && (
                  <li>
                    Moving {fmtDirPct(quote!.changePct - sectorAvgPct)} relative to the {groupOf(stock)} sector average (
                    {fmtDirPct(sectorAvgPct)}).
                  </li>
                )}
                {ana?.sma20 != null && ana?.sma50 != null && (
                  <li>
                    Price is {quote!.ltp >= ana.sma20 ? "above" : "below"} its 20-day average ({fmtINR(ana.sma20)}) and{" "}
                    {quote!.ltp >= ana.sma50 ? "above" : "below"} its 50-day average ({fmtINR(ana.sma50)}).
                  </li>
                )}
                {ana?.rsi != null && (
                  <li>
                    RSI(14) at {fmtNum(ana.rsi, 1)}:{" "}
                    {ana.rsi >= 70
                      ? "above the conventional 70 overbought threshold (descriptive only, not a sell guarantee)."
                      : ana.rsi <= 30
                        ? "below the conventional 30 oversold threshold (descriptive only, not a buy guarantee)."
                        : "within the neutral 30–70 momentum range."}
                  </li>
                )}
              </ul>
            </div>
          )}

          {live && (
            <>
              <div className="range">
                <div className="range-head">
                  <span>Day's low {fmtCurrency(quote!.low)}</span>
                  <span>Day's high {fmtCurrency(quote!.high)}</span>
                </div>
                <div className="range-track">
                  {prevMark !== null && <span className="range-prev" style={{ left: `${prevMark * 100}%` }} title="Previous close" />}
                  <span className={`range-now range-${dir}`} style={{ left: `${range * 100}%` }} />
                </div>
              </div>
              <div className="stats">
                <Stat label="Open" value={fmtINR(quote!.open)} />
                <Stat label="Previous close" value={fmtINR(quote!.prevClose)} />
                <Stat label="Volume" value={fmtCompact(quote!.volume)} />
                {ana?.hi52 != null && <Stat label="52-week high" value={fmtINR(ana.hi52)} />}
                {ana?.lo52 != null && <Stat label="52-week low" value={fmtINR(ana.lo52)} />}
                {ana?.beta != null && <Stat label="Beta vs Nifty 50" value={fmtNum(ana.beta, 2)} />}
                {ana?.sma50 != null && <Stat label="50-day average" value={fmtINR(ana.sma50)} />}
                {ana?.atr != null && <Stat label="Daily range (ATR)" value={fmtINR(ana.atr)} />}
                {ana?.vol != null && <Stat label="Volatility (yearly)" value={`${fmtNum(ana.vol, 1)}%`} />}
                {ana?.ret6 != null && <Stat label="6-month change" value={fmtDirPct(ana.ret6)} tone={dirOf(ana.ret6)} />}
                {ana?.macdHist != null && (
                  <Stat label="MACD momentum" value={ana.macdHist >= 0 ? "Rising" : "Falling"} tone={ana.macdHist >= 0 ? "up" : "down"} />
                )}
                {ana?.pctB != null && (
                  <Stat
                    label="Bollinger %B"
                    value={`${fmtNum(ana.pctB, 2)}${ana.pctB > 1 ? " (stretched up)" : ana.pctB < 0 ? " (stretched down)" : ""}`}
                  />
                )}
                {ana?.chandelier != null && <Stat label="Chandelier exit" value={fmtCurrency(ana.chandelier)} />}
              </div>
            </>
          )}

          {/* 3. Signals (with honesty caveat) */}
          {signal ? (
            <section className="quant">
              <div className="quant-head">
                <ScoreRing score={signal.score} verdict={signal.verdict} size={64} />
                <div className="quant-head-text">
                  <VerdictChip verdict={signal.verdict} full prelim={signal.partial} />
                  <div className="muted small">Quant score {signal.score} out of 99</div>
                </div>
                {signal.rsi !== null && (
                  <div className="quant-rsi">
                    <span className="muted small">RSI (14 day)</span>
                    <span className="quant-rsi-val">{fmtNum(signal.rsi, 1)}</span>
                  </div>
                )}
              </div>
              {signal.partial && (
                <p className="prelim-note">
                  * Preliminary. This reading uses only today's price action. RSI, moving averages and the full score appear once
                  the backend loads daily price history.
                </p>
              )}
              {signal.rsi !== null && <RsiGauge rsi={signal.rsi} />}
              {signal.catalysts.length > 0 && (
                <ul className="catalysts">
                  {signal.catalysts.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              )}
              <p className="fineprint">
                The quant score is a rule-based reading of trend, RSI, 30-day momentum and the 52-week range. It describes what price
                has done, not what it will do, and it is not investment advice.
              </p>
            </section>
          ) : (
            <section className="quant quant-empty muted small">
              {live
                ? "The quant score appears once the backend has loaded this stock's daily price history."
                : "Waiting for data."}
            </section>
          )}

          {/* 4. News */}
          <PanelErrorBoundary title="Latest headlines">
            <NewsList symbol={stock.symbol} name={stock.name} />
          </PanelErrorBoundary>

          {/* 5. Portfolio actions */}
          {signal && isBuy(signal.verdict) && quote && sizing && (
            <section className="sizing">
              <div className="holding-title">Position sizing</div>
              <div className="sizing-row">
                <label className="sizing-input">
                  <span className="muted small">Risk budget (₹)</span>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={riskBudget}
                    onChange={(e) => setRiskBudget(Math.max(0, Number(e.target.value)))}
                  />
                </label>
                <div className="sizing-result">
                  <span className="muted small">Safe purchase quantity</span>
                  <span className="sizing-qty">{fmtNum(sizing.qty)} shares</span>
                </div>
              </div>
              <ul className="sizing-break">
                <li>
                  <span>Price to stop</span>
                  <b>{fmtCurrency(sizing.stopGap)}</b>
                </li>
                <li>
                  <span>Costs ({COST_PCT}% round trip)</span>
                  <b>{fmtCurrency(sizing.costPer)}</b>
                </li>
                <li>
                  <span>Slippage and gap allowance</span>
                  <b>{fmtCurrency(sizing.bufferPer)}</b>
                </li>
                <li>
                  <span>Worst case per share</span>
                  <b>{fmtCurrency(sizing.perShare)}</b>
                </li>
              </ul>
              <p className="muted small chart-note num">
                Capital needed: {fmtCurrency(sizing.qty * quote.ltp)}. Estimated worst case: {fmtCurrency(sizing.maxLoss)}. A stop is not a
                guarantee: if the stock gaps down overnight or trades thinly, you can lose more than this.
              </p>
              {sizing.warnings.map((w) => (
                <p key={w} className="prelim-note">
                  {w}
                </p>
              ))}
            </section>
          )}

          {row ? (
            <div className="holding">
              <div className="holding-title">Your position</div>
              <div className="stats">
                <Stat label="Quantity" value={fmtNum(row.holding.qty)} />
                <Stat label="Average price" value={fmtCurrency(row.holding.avgPrice)} />
                <Stat
                  label="Profit or loss"
                  value={`${fmtDirCurrency(row.pnl)} (${fmtDirPct(row.pnlPct)})`}
                  tone={dirOf(row.pnl)}
                />
                <Stat label="Trailing stop (3.5%)" value={fmtCurrency(row.stopPrice)} tone={row.stopHit ? "down" : undefined} />
              </div>
              {row.stopHit && <div className="stop-hit">Stop triggered</div>}
            </div>
          ) : (
            <button type="button" className="btn btn-primary btn-wide" onClick={onPortfolio}>
              Add to portfolio
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
