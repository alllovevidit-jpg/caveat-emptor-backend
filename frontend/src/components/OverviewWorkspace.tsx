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

  return (
    <div className="ov-wrap">
      {/* Welcome Hero + Live Terminal Preview */}
      <section className="ov-hero-banner" aria-label="SignalDesk market welcome">
        <div className="ov-hero-left">
          <div className="ov-kicker-line">
            <span className={`fresh-badge ${!feed.marketOpen ? "fresh-cached" : feed.stale ? "fresh-stale" : feed.delayed ? "fresh-delayed" : "fresh-live"}`}>
              {!feed.marketOpen ? "NIFTY 500 · MARKET CLOSED" : "LIVE NSE INTELLIGENCE · INDIA"}
            </span>
            <span className="muted small num">
              {quoteTs > 0 ? `As of ${istTimestamp(quoteTs)} IST · ${feed.label || feed.source}` : "NSE Cash"}
            </span>
          </div>
          <h1 className="ov-hero-title">
            See the whole NIFTY 500{" "}
            <em className="ov-hero-accent">before you commit.</em>
          </h1>
          <p className="ov-hero-sub">
            Live prices, market breadth, sector heatmaps, multi-span candlestick charts, and rule-based technical
            signals — with every quote stamped by source and freshness.
          </p>
          <div className="ov-hero-actions">
            <Button variant="primary" size="md" onClick={() => onNavigate("markets")}>
              Open Markets Today
            </Button>
            <Button variant="glass" size="md" onClick={() => onNavigate("heatmap")} style={{ height: 40, padding: "0 18px" }}>
              Explore Heatmap
            </Button>
            <Button variant="ghost" size="md" onClick={() => onNavigate("screener")} style={{ height: 40, padding: "0 14px" }}>
              Screener →
            </Button>
          </div>
          <div className="ov-hero-strip num">
            <span>
              <strong className="pos">▲ {fmtNum(advances)}</strong> Advancers
            </span>
            <span>
              <strong className="neg">▼ {fmtNum(declines)}</strong> Decliners
            </span>
            <span>
              <strong>{fmtNum(live)}/{fmtNum(total)}</strong> Priced
            </span>
            <span>
              {mood}{" "}
              {avg !== null && <strong className={dirClass(dirOf(avg))}>{fmtDirPct(animAvg)}</strong>}
            </span>
            <span>
              Edge: <strong>{EVIDENCE_LABEL[evidence]}</strong>
            </span>
          </div>
        </div>

        <div className="ov-hero-preview" aria-label="Live market snapshot preview">
          <div className="ov-prev-top">
            <div>
              <span className="ov-prev-lbl">NIFTY 50 BENCHMARK</span>
              <div className="ov-prev-px num">
                <strong>{niftyQ ? fmtINR(niftyQ.ltp) : "—"}</strong>
                {niftyQ && (
                  <span className={dirClass(dirOf(niftyQ.changePct))}>
                    {fmtDirPct(niftyQ.changePct)}
                  </span>
                )}
              </div>
            </div>
            <button type="button" className="ov-prev-link" onClick={() => onNavigate("heatmap")}>
              Full Heatmap →
            </button>
          </div>

          <div className="ov-prev-sec-grid" aria-label="Top sectors preview">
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

          <div className="ov-prev-foot num">
            {gainers[0] && (
              <button type="button" className="ov-prev-mover" onClick={() => onOpenStock(gainers[0].stock.symbol)}>
                <span className="pos">▲ {tickerOf(gainers[0].stock.symbol)}</span>
                <span className="pos">{gainers[0].pct != null ? fmtDirPct(gainers[0].pct) : "—"}</span>
              </button>
            )}
            {losers[0] && (
              <button type="button" className="ov-prev-mover" onClick={() => onOpenStock(losers[0].stock.symbol)}>
                <span className="neg">▼ {tickerOf(losers[0].stock.symbol)}</span>
                <span className="neg">{losers[0].pct != null ? fmtDirPct(losers[0].pct) : "—"}</span>
              </button>
            )}
          </div>
        </div>
      </section>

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
      {/* Everything a desk has — Interactive Workspace Grid */}
      <section className="ov-features-sec" aria-label="SignalDesk workspaces">
        <div className="ov-features-head">
          <span className="section-eyebrow">ONE SCREEN · THE WHOLE MARKET</span>
          <h2 className="ov-features-title">
            Six research workspaces. <em>Zero noise.</em>
          </h2>
        </div>
        <div className="ov-feature-grid">
          <button type="button" className="panel ov-feat-card" onClick={() => onNavigate("markets")}>
            <span className="ov-feat-tag">MARKETS TODAY</span>
            <strong>Indices, Breadth &amp; Unusual Volume</strong>
            <p className="muted small">Track 7 benchmarks with 30d sparklines, near-52W extremes, and top session movers.</p>
          </button>
          <button type="button" className="panel ov-feat-card" onClick={() => onNavigate("heatmap")}>
            <span className="ov-feat-tag">SECTOR HEATMAP</span>
            <strong>Two-Level Squarified Treemap</strong>
            <p className="muted small">All 500 stocks sized by traded value or equal weight across 20 industry sectors.</p>
          </button>
          <button type="button" className="panel ov-feat-card" onClick={() => onNavigate("screener")}>
            <span className="ov-feat-tag">STOCK SCREENER</span>
            <strong>Momentum, Volume &amp; Rotation</strong>
            <p className="muted small">Filter NIFTY 500 by RSI(14), SMA 20/50 trend, relative strength, and sector rotation.</p>
          </button>
          <button type="button" className="panel ov-feat-card" onClick={() => onNavigate("workbench")}>
            <span className="ov-feat-tag">CHART WORKBENCH</span>
            <strong>Candles, Key Levels &amp; Compare</strong>
            <p className="muted small">250-day OHLCV candles, Bollinger Bands, client-side drawing tools, and symbol compare.</p>
          </button>
          <button type="button" className="panel ov-feat-card" onClick={() => onNavigate("research")}>
            <span className="ov-feat-tag">SIGNAL EVIDENCE</span>
            <strong>Out-of-Sample Backtest Track Record</strong>
            <p className="muted small">Verify rule-based signal hit rates and drawdowns before trusting any technical setup.</p>
          </button>
          <button type="button" className="panel ov-feat-card" onClick={() => onNavigate("portfolio")}>
            <span className="ov-feat-tag">PAPER PORTFOLIO</span>
            <strong>Risk Sizing &amp; Sector Exposure</strong>
            <p className="muted small">ATR position sizing, trailing stops, and HHI sector concentration stored locally.</p>
          </button>
        </div>
      </section>
    </div>
  );
}
