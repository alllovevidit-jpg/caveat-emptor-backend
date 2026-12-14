import { useEffect, useMemo, useState } from "react";
import { groupOf, INDICES } from "../data/universe";
import { useClock } from "../hooks/useClock";
import { useNews } from "../hooks/useMarketSocket";
import {
  dirClass,
  dirOf,
  fmtCompact,
  fmtCurrency,
  fmtDirCurrency,
  fmtDirPct,
  fmtINR,
  fmtNum,
  istClock,
  tickerOf,
  timeAgo,
} from "../lib/format";
import { classifyQuoteFreshness, quoteSourceName } from "../lib/freshness";
import { clamp, isBuy, sizePosition } from "../lib/quant";
import type { Analytics, FeedState, PortfolioRow, Quote, Row } from "../types/market";
import { ScoreRing, StarIcon, Stat, StockAvatar, VerdictChip } from "./BrandPrimitives";
import { Sparkline } from "./StockCards";
import { ExternalLink } from "./Button";
import { PanelErrorBoundary } from "./PanelErrorBoundary";
import { PriceChart, type ChartMode } from "./PriceChart";

export function WorkbenchView({
  stockRow,
  allRows,
  watchSet,
  quotes,
  analyticsMap,
  ana,
  holdingRow,
  starred,
  feed,
  sectorAvgPct,
  riskBudget,
  setRiskBudget,
  onSelectStock,
  onStar,
  onTrade,
  onPortfolio,
  onEnsureHistory,
}: {
  stockRow: Row;
  allRows: Row[];
  watchSet?: Set<string>;
  quotes?: Record<string, Quote>;
  analyticsMap?: Record<string, Analytics>;
  ana: Analytics | undefined;
  holdingRow: PortfolioRow | undefined;
  starred: boolean;
  feed: FeedState;
  sectorAvgPct: number | null;
  riskBudget: number;
  setRiskBudget: (n: number) => void;
  onSelectStock: (symbol: string) => void;
  onStar: (symbol: string) => void;
  onTrade: (symbol: string, side: "buy" | "sell", qty: number, price: number) => void;
  onPortfolio: () => void;
  onEnsureHistory: (symbol: string) => Promise<void>;
}) {
  const nowMs = useClock();
  const { stock, quote, signal } = stockRow;
  const { items: newsItems, loading: newsLoading, error: newsError } = useNews(stock.symbol, stock.name);
  const [pickedSpan, setSpan] = useState<"1d" | "1w" | "1m" | "3m" | "6m" | "1y" | null>(null);
  const [railTab, setRailTab] = useState<"peers" | "indices" | "watchlist">("peers");
  const [railOpen, setRailOpen] = useState(true);
  const [compareSymbol, setCompareSymbol] = useState<string>("");
  const [showData, setShowData] = useState(false);
  const [histLoading, setHistLoading] = useState(false);
  const [histError, setHistError] = useState<string | null>(null);
  const [retrySeq, setRetrySeq] = useState(0);
  const [switcherQuery, setSwitcherQuery] = useState("");
  const [orderFeedback, setOrderFeedback] = useState("");

  const hist = useMemo(() => ana?.hist ?? [], [ana?.hist]);
  const ohlcHist = useMemo(() => ana?.ohlcHist ?? [], [ana?.ohlcHist]);
  const span: "1d" | "1w" | "1m" | "3m" | "6m" | "1y" =
    pickedSpan ?? (hist.length >= 60 ? "3m" : hist.length >= 2 ? "1m" : "1d");

  useEffect(() => {
    if (hist.length >= 2 && ohlcHist.length >= 2) return;
    let alive = true;
    let retryTimer: number | undefined;
    const attempt = (allowRetry: boolean) => {
      if (!alive) return;
      setHistLoading(true);
      setHistError(null);
      onEnsureHistory(stock.symbol)
        .catch((e: unknown) => {
          if (!alive) return;
          setHistError(e instanceof Error ? e.message : "Could not fetch price history.");
          if (allowRetry) retryTimer = window.setTimeout(() => attempt(false), 4000);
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
  }, [stock.symbol, hist.length, ohlcHist.length, onEnsureHistory, retrySeq]);

  const effective: ChartMode = span === "1d" || hist.length < 2 ? "live" : "hist";
  const shownHist = useMemo(() => {
    if (span === "1w") return hist.slice(-5);
    if (span === "1m") return hist.slice(-22);
    if (span === "3m") return hist.slice(-90);
    if (span === "6m") return hist.slice(-126);
    return hist.slice(-250);
  }, [hist, span]);
  const shownOhlcHist = useMemo(() => {
    if (span === "1w") return ohlcHist.slice(-5);
    if (span === "1m") return ohlcHist.slice(-22);
    if (span === "3m") return ohlcHist.slice(-90);
    if (span === "6m") return ohlcHist.slice(-126);
    return ohlcHist.slice(-250);
  }, [ohlcHist, span]);

  const sectorPeers = useMemo(
    () =>
      allRows
        .filter((r) => r.stock.sector === stock.sector && r.stock.symbol !== stock.symbol)
        .slice(0, 8),
    [allRows, stock.sector, stock.symbol],
  );

  const watchRows = useMemo(
    () => (watchSet ? allRows.filter((r) => watchSet.has(r.stock.symbol)).slice(0, 10) : []),
    [allRows, watchSet],
  );

  useEffect(() => {
    if (!compareSymbol) return;
    if ((analyticsMap?.[compareSymbol]?.hist?.length ?? 0) >= 2) return;
    void onEnsureHistory(compareSymbol).catch(() => undefined);
  }, [compareSymbol, analyticsMap, onEnsureHistory]);

  const live = Boolean(quote);
  const d = dirOf(quote?.changePct ?? 0);
  const fresh = classifyQuoteFreshness(quote, feed, nowMs);
  const stopLevel = holdingRow ? holdingRow.stopPrice : signal?.stop ?? null;
  const sizing = quote && signal ? sizePosition(riskBudget, quote.ltp, signal.stop, ana?.atr ?? null, quote.volume) : null;
  const rangePos = quote && quote.high > quote.low ? clamp((quote.ltp - quote.low) / (quote.high - quote.low), 0, 1) : 0.5;

  const quickChoices = useMemo(() => {
    const q = switcherQuery.trim().toLowerCase();
    if (!q) return allRows.slice(0, 8);
    return allRows.filter((r) => `${r.stock.symbol} ${r.stock.name}`.toLowerCase().includes(q)).slice(0, 8);
  }, [allRows, switcherQuery]);

  const executeSimTrade = (side: "buy" | "sell", qty: number) => {
    if (!quote || !(qty > 0)) return;
    onTrade(stock.symbol, side, qty, quote.ltp);
    setOrderFeedback(`Simulated ${side.toUpperCase()} ${qty} ${tickerOf(stock.symbol)} @ ${fmtCurrency(quote.ltp)}`);
  };

  return (
    <div className="wb-wrap">
      {/* Instrument Bar */}
      <header className="wb-topbar">
        <div className="wb-id-cluster">
          <StockAvatar symbol={stock.symbol} />
          <div>
            <div className="wb-sym-row">
              <h1 className="wb-sym">{tickerOf(stock.symbol)}</h1>
              <span className="wb-sec-tag">{groupOf(stock)}</span>
              <span className={`fresh-badge ${fresh.cssClass}`} title={fresh.title}>
                {fresh.badge}
              </span>
            </div>
            <div className="wb-company">{stock.name} · NSE</div>
          </div>
        </div>

        <div className="wb-switcher">
          <label className="sr-only" htmlFor="wb-switch-input">
            Switch stock
          </label>
          <input
            id="wb-switch-input"
            value={switcherQuery}
            onChange={(e) => setSwitcherQuery(e.target.value)}
            placeholder="Switch stock symbol…"
          />
          {switcherQuery.trim().length > 0 && (
            <div className="wb-switch-pop" role="listbox" aria-label="Matching stocks">
              {quickChoices.length === 0 ? (
                <div className="muted small" style={{ padding: "6px 8px" }}>No matching symbol</div>
              ) : (
                quickChoices.slice(0, 6).map((r) => (
                  <button
                    key={r.stock.symbol}
                    type="button"
                    role="option"
                    aria-selected={r.stock.symbol === stock.symbol}
                    className="wb-switch-item"
                    onClick={() => {
                      setSwitcherQuery("");
                      setOrderFeedback("");
                      onSelectStock(r.stock.symbol);
                    }}
                  >
                    <strong>{tickerOf(r.stock.symbol)}</strong>
                    <span className="muted small">{r.stock.name}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="wb-head-actions">
          <button
            type="button"
            className="btn btn-ghost"
            aria-expanded={railOpen}
            onClick={() => setRailOpen((v) => !v)}
          >
            {railOpen ? "Hide Rail" : "Show Rail"}
          </button>
          <button type="button" className={`btn btn-ghost ${starred ? "btn-on" : ""}`} onClick={() => onStar(stock.symbol)} aria-pressed={starred}>
            <StarIcon filled={starred} size={16} />
            <span>{starred ? "Starred" : "Watchlist"}</span>
          </button>
        </div>
      </header>

      <div className={`wb-grid ${railOpen ? "" : "wb-grid-collapsed"}`.trim()}>
        {/* Main Left Analytical Column (8 cols) */}
        <div className="wb-main">
          <article className="panel wb-chart-card">
            <div className="ov-panel-head">
              <div>
                <div className="wb-price-line num">
                  <strong className="wb-price">{live ? fmtCurrency(quote!.ltp) : "—"}</strong>
                  {live && (
                    <span className={`chg ${dirClass(d)}`}>
                      {fmtDirCurrency(quote!.change)} ({fmtDirPct(quote!.changePct)})
                    </span>
                  )}
                </div>
                <div className="muted small num">
                  {live
                    ? `${quoteSourceName(quote!.source, quote!.exchange)} · ${quote!.timestampEstimated ? "Received" : "As of"} ${istClock(quote!.ts)} IST`
                    : "Waiting for quote from backend"}
                </div>
              </div>

              <div className="ov-chart-tools">
                <div
                  className="seg seg-small"
                  role="group"
                  aria-label="Chart range"
                  onKeyDown={(e) => {
                    const order = (hist.length >= 2 ? ["1d", "1w", "1m", "3m", "6m", "1y"] : ["1d"]) as Array<"1d" | "1w" | "1m" | "3m" | "6m" | "1y">;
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
                  {(["1d", "1w", "1m", "3m", "6m", "1y"] as const).map((sp) => {
                    const disabled = sp !== "1d" && hist.length < 2;
                    const pressed = sp === "1d" ? effective === "live" : effective === "hist" && span === sp;
                    return (
                      <button
                        key={sp}
                        type="button"
                        className={pressed ? "seg-on" : ""}
                        aria-pressed={pressed}
                        disabled={disabled}
                        title={disabled ? "Needs daily history" : undefined}
                        onClick={() => setSpan(sp)}
                      >
                        {sp.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
                <label className="select-wrap" style={{ minWidth: 130 }}>
                  <span>Compare</span>
                  <select
                    aria-label="Compare symbol"
                    value={compareSymbol}
                    onChange={(e) => setCompareSymbol(e.target.value)}
                  >
                    <option value="">None</option>
                    <option value="NIFTY50">Nifty 50</option>
                    {sectorPeers.slice(0, 5).map((p) => (
                      <option key={p.stock.symbol} value={p.stock.symbol}>
                        {tickerOf(p.stock.symbol)}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="btn btn-ghost chart-data-btn"
                  aria-expanded={showData}
                  onClick={() => setShowData((v) => !v)}
                >
                  {showData ? "Hide Data" : "View Data"}
                </button>
              </div>
            </div>

            <div className="wb-chart-stage">
              <PriceChart
                symbolKey={stock.symbol}
                stockName={stock.name}
                rangeLabel={span === "1d" ? "live session" : span === "1w" ? "1 week" : span === "1m" ? "1 month" : span === "3m" ? "3 months" : span === "6m" ? "6 months" : "1 year"}
                mode={effective}
                hist={shownHist}
                ohlcHist={shownOhlcHist}
                totalHistCount={hist.length}
                stop={stopLevel}
                stopLabel={holdingRow ? "Trailing stop (3.5%)" : "Suggested stop (−5%)"}
                target={signal?.target ?? null}
                sma20={ana?.sma20 ?? null}
                sma50={ana?.sma50 ?? null}
                atr={ana?.atr ?? null}
                compareSymbol={compareSymbol || null}
                compareHist={compareSymbol ? (analyticsMap?.[compareSymbol]?.hist ?? []) : []}
                showData={showData}
                loading={histLoading}
                error={effective === "hist" ? histError : null}
                onRetry={() => setRetrySeq((n) => n + 1)}
                quote={quote}
                marketOpen={feed.marketOpen}
                feedNote={feed.note || feed.detail}
              />
            </div>

            {live && (
              <div className="range" style={{ marginTop: 12 }}>
                <div className="range-head num">
                  <span>Day low {fmtCurrency(quote!.low)}</span>
                  <span>Day high {fmtCurrency(quote!.high)}</span>
                </div>
                <div className="range-track">
                  <span className={`range-now range-${d}`} style={{ left: `${rangePos * 100}%` }} />
                </div>
              </div>
            )}
          </article>

          <article className="panel">
            <h2 className="panel-title">Key Technical &amp; Session Metrics</h2>
            <div className="stats">
              <Stat label="Open" value={live ? fmtINR(quote!.open) : "—"} />
              <Stat label="Previous close" value={live ? fmtINR(quote!.prevClose) : "—"} />
              <Stat label="Volume" value={live ? fmtCompact(quote!.volume) : "—"} />
              <Stat label="52-week high" value={ana?.hi52 != null ? fmtINR(ana.hi52) : "—"} />
              <Stat label="52-week low" value={ana?.lo52 != null ? fmtINR(ana.lo52) : "—"} />
              <Stat label="20-day SMA" value={ana?.sma20 != null ? fmtINR(ana.sma20) : "—"} />
              <Stat label="50-day SMA" value={ana?.sma50 != null ? fmtINR(ana.sma50) : "—"} />
              <Stat label="RSI (14)" value={ana?.rsi != null ? fmtNum(ana.rsi, 1) : "—"} />
              <Stat label="ATR (14)" value={ana?.atr != null ? fmtINR(ana.atr) : "—"} />
              <Stat label="Beta vs NIFTY 50" value={ana?.beta != null ? fmtNum(ana.beta, 2) : "—"} />
              <Stat label="Volatility (yr)" value={ana?.vol != null ? `${fmtNum(ana.vol, 1)}%` : "—"} />
              <Stat
                label="6-month return"
                value={ana?.ret6 != null ? fmtDirPct(ana.ret6) : "—"}
                tone={ana?.ret6 != null ? dirOf(ana.ret6) : undefined}
              />
            </div>
          </article>

          {live && (
            <article className="panel drawer-context">
              <div className="drawer-context-head">
                <span>Contextual Research Notes</span>
                <span className="muted">Descriptive · Non-Advisory</span>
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
                    Trading {quote!.ltp >= ana.sma20 ? "above" : "below"} 20-day SMA ({fmtINR(ana.sma20)}) and{" "}
                    {quote!.ltp >= ana.sma50 ? "above" : "below"} 50-day SMA ({fmtINR(ana.sma50)}).
                  </li>
                )}
                {ana?.rsi != null && (
                  <li>
                    RSI(14) is {fmtNum(ana.rsi, 1)} —{" "}
                    {ana.rsi >= 70
                      ? "above the conventional 70 overbought threshold (descriptive observation only, not a sell prediction)."
                      : ana.rsi <= 30
                        ? "below the conventional 30 oversold threshold (descriptive observation only, not a buy guarantee)."
                        : "inside the neutral 30–70 momentum band."}
                  </li>
                )}
              </ul>
            </article>
          )}
        </div>

        {/* Right Decision & News Column (4 cols) */}
        {railOpen && (
        <aside className="wb-side">
          <article className="panel">
            <div className="ov-panel-head">
              <h2 className="panel-title" style={{ margin: 0 }}>
                Quant Signal Breakdown
              </h2>
              {signal && <ScoreRing score={signal.score} verdict={signal.verdict} size={38} />}
            </div>
            {signal ? (
              <div className="wb-sig-body">
                <div className="wb-sig-top">
                  <VerdictChip verdict={signal.verdict} />
                  <span className="muted small">{signal.conviction}</span>
                </div>
                <ul className="reasons" style={{ margin: 0 }}>
                  {signal.catalysts.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
                <p className="signal-caveat">
                  Technical labels describe recent price action and are not investment advice; see Backtest &amp; Signals for empirical
                  evidence.
                </p>
              </div>
            ) : (
              <p className="muted small">
                A signal needs at least 20 days of price history. It will appear when that loads.
              </p>
            )}
          </article>

          <article className="panel">
            <div className="ov-panel-head">
              <h2 className="panel-title" style={{ margin: 0 }}>
                Simulated Paper Ticket
              </h2>
              <button type="button" className="link small" onClick={onPortfolio}>
                Open Portfolio →
              </button>
            </div>

            {holdingRow ? (
              <div className="holding-box">
                <div className="num small">
                  Position: <strong>{fmtNum(holdingRow.holding.qty)} sh</strong> · Avg {fmtCurrency(holdingRow.holding.avgPrice)}
                </div>
                <div className={`num small ${dirClass(dirOf(holdingRow.pnl))}`}>
                  Unrealised: {fmtDirCurrency(holdingRow.pnl)} ({fmtDirPct(holdingRow.pnlPct)})
                </div>
                <div className="muted small num">Trailing stop (3.5%): {fmtCurrency(holdingRow.stopPrice)}</div>
              </div>
            ) : (
              <p className="muted small" style={{ margin: "0 0 10px" }}>
                No paper position in {tickerOf(stock.symbol)}. Stored locally in browser only.
              </p>
            )}

            <div className="budget-row">
              <label htmlFor="wb-risk-budget">Risk per trade (₹)</label>
              <input
                id="wb-risk-budget"
                type="number"
                min={500}
                step={500}
                value={riskBudget}
                onChange={(e) => setRiskBudget(Math.max(500, Number(e.target.value) || 500))}
              />
            </div>

            {sizing && quote && (
              <div className="muted small num" style={{ marginBottom: 10 }}>
                ATR-sized qty: <strong>{fmtNum(sizing.qty)} sh</strong> (est. value {fmtCurrency(sizing.qty * quote.ltp)}, max risk{" "}
                {fmtCurrency(sizing.maxLoss)}, stop {fmtCurrency(signal!.stop)})
              </div>
            )}

            <div className="wb-trade-btns">
              <button type="button" className="btn btn-primary" disabled={!live} onClick={() => executeSimTrade("buy", 1)}>
                Paper: add 1
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!live || !holdingRow}
                onClick={() => executeSimTrade("sell", 1)}
              >
                Paper: reduce 1
              </button>
              {sizing && isBuy(signal?.verdict ?? "HOLD") && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={!live || sizing.qty <= 0}
                  onClick={() => executeSimTrade("buy", sizing.qty)}
                >
                  Paper: add {fmtNum(sizing.qty)} (risk-sized)
                </button>
              )}
            </div>
            {orderFeedback && (
              <div className="txt-up small" role="status" style={{ marginTop: 8 }}>
                {orderFeedback}
              </div>
            )}
          </article>

          <article className="panel">
            <div className="ov-panel-head" style={{ marginBottom: 10 }}>
              <h2 className="panel-title" style={{ margin: 0 }}>Market Rail</h2>
              <div className="seg seg-small" role="tablist" aria-label="Chart side rail">
                <button
                  type="button"
                  role="tab"
                  aria-selected={railTab === "peers"}
                  className={railTab === "peers" ? "seg-on" : ""}
                  onClick={() => setRailTab("peers")}
                >
                  Peers
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={railTab === "indices"}
                  className={railTab === "indices" ? "seg-on" : ""}
                  onClick={() => setRailTab("indices")}
                >
                  Indices
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={railTab === "watchlist"}
                  className={railTab === "watchlist" ? "seg-on" : ""}
                  onClick={() => setRailTab("watchlist")}
                >
                  Watchlist
                </button>
              </div>
            </div>
            {railTab === "peers" ? (
              <div className="wb-rail-list">
                {sectorPeers.length === 0 ? (
                  <p className="muted small">No sector peers found.</p>
                ) : (
                  sectorPeers.map((p) => {
                    const phist = analyticsMap?.[p.stock.symbol]?.hist;
                    return (
                      <button
                        key={p.stock.symbol}
                        type="button"
                        className="wb-rail-row"
                        onClick={() => onSelectStock(p.stock.symbol)}
                      >
                        <span className="wb-rail-sym">{tickerOf(p.stock.symbol)}</span>
                        <span className="wb-rail-spark">
                          {phist && phist.length >= 2 ? (
                            <Sparkline hist={phist.slice(-20)} dir={dirOf(p.pct ?? 0)} />
                          ) : null}
                        </span>
                        <span className="wb-rail-px num">{p.price != null ? fmtCurrency(p.price) : "—"}</span>
                        <span className={`wb-rail-pct num ${dirClass(dirOf(p.pct ?? NaN))}`}>
                          {p.pct != null ? fmtDirPct(p.pct) : "—"}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            ) : railTab === "indices" ? (
              <div className="wb-rail-list">
                {INDICES.map((idx) => {
                  const q = quotes?.[idx.key];
                  return (
                    <div key={idx.key} className="wb-rail-row wb-rail-static">
                      <span className="wb-rail-sym">{idx.label}</span>
                      <span className="wb-rail-px num">{q ? fmtNum(q.ltp, 2) : "—"}</span>
                      <span className={`wb-rail-pct num ${dirClass(dirOf(q?.changePct ?? NaN))}`}>
                        {q ? fmtDirPct(q.changePct) : "—"}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="wb-rail-list">
                {watchRows.length === 0 ? (
                  <p className="muted small">Star stocks to pin them here.</p>
                ) : (
                  watchRows.map((w) => {
                    const whist = analyticsMap?.[w.stock.symbol]?.hist;
                    return (
                      <button
                        key={w.stock.symbol}
                        type="button"
                        className="wb-rail-row"
                        onClick={() => onSelectStock(w.stock.symbol)}
                      >
                        <span className="wb-rail-sym">{tickerOf(w.stock.symbol)}</span>
                        <span className="wb-rail-spark">
                          {whist && whist.length >= 2 ? (
                            <Sparkline hist={whist.slice(-20)} dir={dirOf(w.pct ?? 0)} />
                          ) : null}
                        </span>
                        <span className="wb-rail-px num">{w.price != null ? fmtCurrency(w.price) : "—"}</span>
                        <span className={`wb-rail-pct num ${dirClass(dirOf(w.pct ?? NaN))}`}>
                          {w.pct != null ? fmtDirPct(w.pct) : "—"}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </article>

          <PanelErrorBoundary title="Latest Headlines">
            <article className="panel">
              <h2 className="panel-title">Latest Headlines</h2>
              {newsLoading && <p className="muted small">Loading headlines…</p>}
              {!newsLoading && newsItems.length === 0 && (
                <p className="muted small">{newsError || "No recent headlines available."}</p>
              )}
              <ul className="news-list">
                {newsItems.map((n) => (
                  <li key={n.url}>
                    <ExternalLink href={n.url}>{n.title}</ExternalLink>
                    <span className="muted small">
                      {n.source}
                      {n.ts ? ` · ${timeAgo(n.ts, nowMs)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          </PanelErrorBoundary>
        </aside>
        )}
      </div>
    </div>
  );
}
