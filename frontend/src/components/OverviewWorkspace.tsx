import { useMemo, useState } from "react";
import { INDICES } from "../data/universe";
import { useClock } from "../hooks/useClock";
import { useAnimatedNumber } from "../hooks/useMotion";
import { useCommodities, useFnoOi, useMarketNews } from "../hooks/useMarketModules";
import { dirClass, dirOf, fmtCompact, fmtCrore, fmtCurrency, fmtDirPct, fmtINR, fmtNum, istTimestamp, tickerOf, timeAgo } from "../lib/format";
import { classifyQuoteFreshness, formatEodBadge, quoteSourceName } from "../lib/freshness";
import { computeScreenerEntries } from "../lib/screenerBoards";
import { heatmapStepClass, squarify } from "../lib/treemap";
import type { Analytics, Evidence, FeedState, Quote, Row, WorkspaceView } from "../types/market";
import { ExternalLink } from "./Button";
import { PriceChart, type ChartMode } from "./PriceChart";
import { Badge, Button, Card, Popover, SectionHeader, Sparkline, StatusPill, Tabs } from "./ui";

function indexMood(key: string, pct: number, level: number | undefined): { label: string; tone: "up" | "down" | "flat" } {
  if (key === "INDIAVIX") {
    const v = level ?? 0;
    if (v <= 0) return { label: "—", tone: "flat" };
    if (v < 14) return { label: "Calm", tone: "up" };
    if (v <= 20) return { label: "Moderate", tone: "flat" };
    return { label: "Elevated", tone: "down" };
  }
  if (pct >= 0.35) return { label: "Bullish", tone: "up" };
  if (pct <= -0.35) return { label: "Bearish", tone: "down" };
  return { label: "Flat", tone: "flat" };
}

export function OverviewWorkspace({
  quotes,
  analytics,
  rows,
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
  feed,
  onOpenStock,
  onWorkbenchStock,
  onDrillSector,
  onNavigate,
}: {
  quotes: Record<string, Quote>;
  analytics: Record<string, Analytics>;
  rows: Row[];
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
  const commodities = useCommodities();
  const marketNews = useMarketNews();
  const fno = useFnoOi();
  const [pickedChartSpan, setChartSpan] = useState<"1d" | "1w" | "1m" | "3m" | "1y" | null>(null);
  const [showChartData, setShowChartData] = useState(false);
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [moverTab, setMoverTab] = useState<"gainers" | "losers" | "volume" | "extremes">("gainers");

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
  const niftyQ = quotes["NIFTY50"];
  const quoteTs = niftyQ?.ts || feed.lastQuoteAt || 0;
  const asOfLabel = feed.eodMeta?.asOf
    ? formatEodBadge(feed.eodMeta)
    : quoteTs > 0
      ? `${istTimestamp(quoteTs)} IST`
      : "NSE session";
  const sourceLabel = feed.label || feed.source || "NSE EOD";

  // Volume surge list (by quote volume / 20d avg volume or turnover fallback)
  const volumeSurgeRows = useMemo(() => {
    const scored = rows
      .filter((r) => r.quote && r.price > 0)
      .map((r) => {
        const vol = r.quote?.volume ?? 0;
        const avgVol = analytics[r.stock.symbol]?.avgVol20 ?? 0;
        const ratio = avgVol > 0 ? vol / avgVol : 0;
        return { row: r, ratio, turnover: r.price * vol };
      });
    scored.sort((a, b) => (b.ratio !== a.ratio ? b.ratio - a.ratio : b.turnover - a.turnover));
    return scored.slice(0, 8).map((s) => s.row);
  }, [rows, analytics]);

  const tableRows = useMemo(() => {
    if (moverTab === "gainers") return gainers.slice(0, 8);
    if (moverTab === "losers") return losers.slice(0, 8);
    if (moverTab === "volume") return volumeSurgeRows.length > 0 ? volumeSurgeRows : active.slice(0, 8);
    return [...nearHighs, ...nearLows].slice(0, 8);
  }, [moverTab, gainers, losers, volumeSurgeRows, active, nearHighs, nearLows]);

  // Real squarified treemap preview for top 50 liquid constituents grouped by sector
  const previewTreemap = useMemo(() => {
    const priced = rows
      .filter((r) => r.quote && r.price > 0)
      .slice()
      .sort((a, b) => (b.price * (b.quote?.volume ?? 0)) - (a.price * (a.quote?.volume ?? 0)))
      .slice(0, 50);
    const bySec = new Map<string, Row[]>();
    for (const r of priced) {
      const list = bySec.get(r.stock.sector) ?? [];
      list.push(r);
      bySec.set(r.stock.sector, list);
    }
    const W = 800;
    const H = 420;
    const secBuckets = Array.from(bySec.entries()).map(([name, items]) => {
      const tiles = items.map((r) => ({
        id: r.stock.symbol,
        value: Math.max(1, Math.sqrt(r.price * (r.quote?.volume ?? 1))),
        row: r,
      }));
      tiles.sort((a, b) => b.value - a.value);
      return {
        id: name,
        value: tiles.reduce((s, t) => s + t.value, 0),
        name,
        items: tiles,
      };
    });
    const secRects = squarify(secBuckets, W, H, 0, 0);
    return secRects.map((sr) => {
      const showHead = sr.w >= 84 && sr.h >= 46;
      const headH = showHead ? 22 : 0;
      const innerW = Math.max(1, sr.w - 4);
      const innerH = Math.max(1, sr.h - headH - 4);
      const tileRects = squarify(sr.item.items, innerW, innerH, 2, headH + 2);
      return {
        name: sr.item.name,
        count: sr.item.items.length,
        leftPct: (sr.x / W) * 100,
        topPct: (sr.y / H) * 100,
        widthPct: (sr.w / W) * 100,
        heightPct: (sr.h / H) * 100,
        showHead,
        tiles: tileRects.map((t) => ({
          row: t.item.row,
          pxW: t.w,
          pxH: t.h,
          leftPct: (t.x / sr.w) * 100,
          topPct: (t.y / sr.h) * 100,
          widthPct: (t.w / sr.w) * 100,
          heightPct: (t.h / sr.h) * 100,
        })),
      };
    });
  }, [rows]);

  // Live Signals (Momentum, Volume anomaly, Relative strength) top 5 each
  const signalBoards = useMemo(() => {
    const sectorAvgMap = new Map<string, number>();
    for (const s of sectors) {
      if (s.avg !== null) sectorAvgMap.set(s.name, s.avg);
    }
    const entries = computeScreenerEntries(rows, analytics, sectorAvgMap);
    const momentum = entries
      .filter((e) => e.momentumScore !== null)
      .sort((a, b) => (b.momentumScore ?? -999) - (a.momentumScore ?? -999))
      .slice(0, 5);
    const volAnomaly = entries
      .filter((e) => e.volRatio !== null)
      .sort((a, b) => (b.volRatio ?? -999) - (a.volRatio ?? -999))
      .slice(0, 5);
    const relStrength = entries
      .filter((e) => e.rsScore !== null)
      .sort((a, b) => (b.rsScore ?? -999) - (a.rsScore ?? -999))
      .slice(0, 5);
    return { momentum, volAnomaly, relStrength };
  }, [rows, analytics, sectors]);

  // 30-session breadth / benchmark sparkline from NIFTY500 or NIFTY50 history
  const breadthCurve = useMemo(() => {
    const ref = analytics["NIFTY500"]?.hist ?? analytics["NIFTY50"]?.hist ?? [];
    return ref.slice(-30);
  }, [analytics]);

  const scrollToTerminal = () => {
    document.getElementById("home-terminal")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="ov-wrap">
      {/* =================================================================
          STAGE 1 — Full-Screen Welcome Stage (100svh)
         ================================================================= */}
      <section className="sd-welcome" aria-label="SignalDesk welcome">
        <div className="sd-welcome-grid" aria-hidden="true" />
        <div className="sd-welcome-inner">
          <div className="sd-welcome-mark" aria-hidden="true">
            <svg viewBox="0 0 64 64" width="160" height="160" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <linearGradient id="sd-w-bg" x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stopColor="#143552" />
                  <stop offset="0.55" stopColor="#0b1523" />
                  <stop offset="1" stopColor="#060a11" />
                </linearGradient>
                <linearGradient id="sd-w-line" x1="14" y1="48" x2="50" y2="16" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stopColor="#2dd4ff" />
                  <stop offset="0.55" stopColor="#38e0c4" />
                  <stop offset="1" stopColor="#3ddc97" />
                </linearGradient>
                <linearGradient id="sd-w-sheen" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
                  <stop offset="0.45" stopColor="#ffffff" stopOpacity="0" />
                  <stop offset="0.5" stopColor="#a4e8ff" stopOpacity="0.18" />
                  <stop offset="0.55" stopColor="#ffffff" stopOpacity="0" />
                  <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
                </linearGradient>
                <clipPath id="sd-w-clip">
                  <rect x="2" y="2" width="60" height="60" rx="16" />
                </clipPath>
              </defs>
              <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#sd-w-bg)" />
              <g clipPath="url(#sd-w-clip)">
                <rect className="sd-welcome-sheen" x="-64" y="-8" width="128" height="80" fill="url(#sd-w-sheen)" />
              </g>
              <rect
                className="sd-welcome-frame"
                x="2.75"
                y="2.75"
                width="58.5"
                height="58.5"
                rx="15.25"
                fill="none"
                stroke="#7dd3fc"
                strokeOpacity=".36"
                strokeWidth="1.4"
              />
              {/* Architectural guide track */}
              <path
                d="M46 20 H27 a7 7 0 0 0 0 14 H37 a7 7 0 0 1 0 14 H17"
                fill="none"
                stroke="#a4c1dd"
                strokeOpacity=".12"
                strokeWidth="4.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Soft luminous under-stroke */}
              <path
                className="sd-welcome-draw-glow"
                d="M46 20 H27 a7 7 0 0 0 0 14 H37 a7 7 0 0 1 0 14 H17"
                fill="none"
                stroke="url(#sd-w-line)"
                strokeOpacity=".22"
                strokeWidth="8.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Precision primary S trace */}
              <path
                className="sd-welcome-draw"
                d="M46 20 H27 a7 7 0 0 0 0 14 H37 a7 7 0 0 1 0 14 H17"
                fill="none"
                stroke="url(#sd-w-line)"
                strokeWidth="4.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle className="sd-welcome-ping" cx="46" cy="20" r="9.5" fill="none" stroke="#3ddc97" strokeWidth="1.5" />
              <circle className="sd-welcome-node" cx="46" cy="20" r="7.5" fill="#3ddc97" fillOpacity=".18" />
              <circle className="sd-welcome-node" cx="46" cy="20" r="4.2" fill="#3ddc97" />
            </svg>
          </div>

          <h1 className="sd-welcome-wordmark">
            Signal<span>Desk</span>
          </h1>
          <div className="sd-welcome-rule" aria-hidden="true" />
          <p className="sd-welcome-tagline">Indian market intelligence, without the noise.</p>

          <div className="sd-welcome-status num" role="status">
            <span className={`sd-pulse-dot ${feed.marketOpen ? "sd-dot-live" : "sd-dot-eod"}`} aria-hidden="true" />
            <span>{feed.marketOpen ? "NSE Live" : asOfLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{fmtNum(live)}/{fmtNum(total)} NIFTY 500 priced</span>
            <span aria-hidden="true">·</span>
            <span className={dirClass(dirOf(avg ?? 0))}>
              Universe avg {avg !== null ? fmtDirPct(animAvg) : "—"}
            </span>
          </div>

          <div className="sd-welcome-actions">
            <Button variant="glass" size="lg" onClick={scrollToTerminal}>
              Open the terminal
            </Button>
            <Button variant="glass" size="lg" onClick={() => onNavigate("about")}>
              How it works
            </Button>
          </div>
        </div>

        <button type="button" className="sd-scroll-cue" onClick={scrollToTerminal} aria-label="Scroll to terminal">
          <span>Scroll</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </section>

      {/* =================================================================
          STAGE 2 — Ordered Home Terminal
         ================================================================= */}
      <div id="home-terminal" className="sd-home-terminal">
        {/* Block 1: All 7 Benchmark Index Cards + Active Chart */}
        <section className="sd-home-block" aria-label="Benchmark indices">
          <SectionHeader
            title="Benchmark Indices"
            description="Seven Indian market benchmarks with 30-session trajectory, directional mood, and interactive chart."
            asOf={asOfLabel}
            source={sourceLabel}
            action={
              <Button variant="ghost" size="sm" onClick={() => onNavigate("markets")}>
                View all →
              </Button>
            }
          />

          <div className="sd-idx-grid">
            {INDICES.map(({ key, label }) => {
              const q = quotes[key];
              const ana = analytics[key];
              const hist30 = (ana?.hist ?? []).slice(-30);
              const d = dirOf(q?.changePct ?? 0);
              const m = indexMood(key, q?.changePct ?? 0, q?.ltp);
              const pillTone = m.tone === "flat" ? "neutral" : m.tone;
              const isSelected = selectedIndexKey === key;
              return (
                <Card key={key} variant={isSelected ? "raised" : "flat"} className={`sd-idx-card ${isSelected ? "sd-idx-card-on" : ""}`}>
                  <div className="sd-idx-top">
                    <button type="button" className="sd-idx-select" onClick={() => onSelectIndex(key)} aria-pressed={isSelected}>
                      <strong>{label}</strong>
                    </button>
                    <StatusPill tone={pillTone}>{m.label}</StatusPill>
                  </div>
                  <div className="sd-idx-mid">
                    <div className="sd-idx-vals num">
                      <span className="sd-idx-ltp">{q ? fmtINR(q.ltp) : "—"}</span>
                      {q ? (
                        <span className={dirClass(d)}>
                          {fmtDirPct(q.changePct)} ({q.change >= 0 ? "+" : "−"}
                          {fmtNum(Math.abs(q.change), 1)})
                        </span>
                      ) : (
                        <span className="muted small">Waiting for quote</span>
                      )}
                    </div>
                    <div className="sd-idx-spark">
                      <Sparkline hist={hist30} dir={d} />
                    </div>
                  </div>
                  <div className="sd-idx-foot num">
                    <span className="muted small">{q ? quoteSourceName(q.source, q.exchange) : sourceLabel}</span>
                    <button type="button" className="link small" onClick={() => onWorkbenchStock(key)}>
                      Open chart →
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>

          <Card variant="flat" className="ov-chart-panel">
            <div className="ov-panel-head">
              <div className="ov-chart-id">
                <div className="ov-chart-title-row">
                  <h3>{idxMeta.label}</h3>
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
                <Button variant="ghost" size="sm" onClick={() => setShowChartData((v) => !v)}>
                  {showChartData ? "Hide Data" : "Data Table"}
                </Button>
                <Button variant="tonal" size="sm" onClick={() => onWorkbenchStock(idxMeta.key)}>
                  Full Chart ↗
                </Button>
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
          </Card>
        </section>

        {/* Block 2: Nifty 50 Heatmap Preview + Top 5 Gainers / Losers */}
        <section className="sd-home-block" aria-label="Nifty 50 heatmap preview">
          <SectionHeader
            title="Market Heatmap Preview"
            description="Most-active 50 constituents grouped by sector, alongside top 5 upside and downside movers."
            asOf={asOfLabel}
            source={sourceLabel}
            action={
              <Button variant="ghost" size="sm" onClick={() => onNavigate("heatmap")}>
                Full Heatmap →
              </Button>
            }
          />

          <div className="sd-hm-preview-grid">
            <Card variant="flat" className="sd-hm-preview-map">
              {previewTreemap.length === 0 ? (
                <p className="muted small">Waiting for constituent quotes…</p>
              ) : (
                <div className="hm-stage" style={{ height: 420 }} role="region" aria-label="Top 50 market treemap preview">
                  {previewTreemap.map((sec) => (
                    <div
                      key={sec.name}
                      className="hm-sec-box"
                      style={{
                        left: `${sec.leftPct}%`,
                        top: `${sec.topPct}%`,
                        width: `${sec.widthPct}%`,
                        height: `${sec.heightPct}%`,
                      }}
                    >
                      {sec.showHead && (
                        <div className="hm-sec-head-link" style={{ cursor: "default" }}>
                          <span className="hm-sec-title">{sec.name}</span>
                          <span className="hm-sec-meta">{sec.count}</span>
                        </div>
                      )}
                      {sec.tiles.map((t) => {
                        const sym = tickerOf(t.row.stock.symbol);
                        const stepCls = heatmapStepClass("day", {
                          pct: t.row.pct ?? 0,
                          hasQuote: t.row.pct != null,
                          volRatio: null,
                          pos52: null,
                        });
                        const showSym = t.pxW >= sym.length * 6.5 + 8 && t.pxH >= 20;
                        const showPct = t.pxW >= 50 && t.pxH >= 36;
                        return (
                          <button
                            key={t.row.stock.symbol}
                            type="button"
                            className={`hm-tile ${stepCls}`}
                            style={{
                              left: `${t.leftPct}%`,
                              top: `${t.topPct}%`,
                              width: `${t.widthPct}%`,
                              height: `${t.heightPct}%`,
                            }}
                            onClick={() => onOpenStock(t.row.stock.symbol)}
                            title={`${sym} · ${t.row.stock.name} · ${fmtCurrency(t.row.price)} (${fmtDirPct(t.row.pct)})`}
                          >
                            {showSym && <span className="hm-tile-sym">{sym}</span>}
                            {showPct && <span className="hm-tile-pct">{fmtDirPct(t.row.pct)}</span>}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <div className="sd-hm-side-movers">
              <Card variant="flat">
                <div className="sd-mini-head">
                  <strong>Top 5 Gainers</strong>
                  <StatusPill tone="up">Advancing</StatusPill>
                </div>
                <ul className="sd-mini-list num">
                  {gainers.slice(0, 5).map((r) => (
                    <li key={r.stock.symbol}>
                      <button type="button" className="sd-mini-row" onClick={() => onOpenStock(r.stock.symbol)}>
                        <span>{tickerOf(r.stock.symbol)}</span>
                        <span className="pos">{fmtDirPct(r.pct)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card variant="flat">
                <div className="sd-mini-head">
                  <strong>Top 5 Losers</strong>
                  <StatusPill tone="down">Declining</StatusPill>
                </div>
                <ul className="sd-mini-list num">
                  {losers.slice(0, 5).map((r) => (
                    <li key={r.stock.symbol}>
                      <button type="button" className="sd-mini-row" onClick={() => onOpenStock(r.stock.symbol)}>
                        <span>{tickerOf(r.stock.symbol)}</span>
                        <span className="neg">{fmtDirPct(r.pct)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>
        </section>

        {/* Block 3: Top Movers Preview */}
        <section className="sd-home-block" aria-label="Top movers preview">
          <SectionHeader
            title="Top Movers"
            description="Session leaders ranked by day change, volume surge, and 52-week proximity."
            asOf={asOfLabel}
            source={sourceLabel}
            action={
              <Button variant="ghost" size="sm" onClick={() => onNavigate("movers")}>
                View all →
              </Button>
            }
          />

          <Card variant="flat">
            <div className="sd-movers-toolbar">
              <Tabs
                ariaLabel="Mover category preview"
                value={moverTab}
                onChange={setMoverTab}
                items={[
                  { id: "gainers", label: "Gainers" },
                  { id: "losers", label: "Losers" },
                  { id: "volume", label: "Volume surge" },
                  { id: "extremes", label: `52-week (${nearHighs.length + nearLows.length})` },
                ]}
              />
            </div>

            <div className="ov-table-wrap">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th scope="col">Instrument</th>
                    <th scope="col">Sector</th>
                    <th scope="col" className="col-num">Last</th>
                    <th scope="col" className="col-num">Change</th>
                    <th scope="col" className="col-num">Volume / Turnover</th>
                    <th scope="col" className="col-num">Chart</th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="muted small">Waiting for market quotes.</td>
                    </tr>
                  ) : (
                    tableRows.map((r) => {
                      const d = dirOf(r.pct);
                      return (
                        <tr key={r.stock.symbol}>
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
                              ? moverTab === "volume"
                                ? fmtCompact(r.quote.volume)
                                : fmtCrore(r.price * r.quote.volume)
                              : "—"}
                          </td>
                          <td className="col-num">
                            <button type="button" className="link small" onClick={() => onWorkbenchStock(r.stock.symbol)}>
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
          </Card>
        </section>

        {/* Block 4: Live Signals (Momentum, Volume anomaly, Relative strength) */}
        <section className="sd-home-block" aria-label="Live technical signals">
          <SectionHeader
            title="Live Signals"
            description="Quantitative rankings computed from price momentum, 20-day volume anomaly, and sector-relative strength."
            asOf={asOfLabel}
            source="SignalDesk Quant"
            action={
              <div className="sd-inline-actions">
                <div className="sd-pop-wrap">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-expanded={formulaOpen}
                    onClick={() => setFormulaOpen((v) => !v)}
                  >
                    How is this calculated?
                  </Button>
                  <Popover open={formulaOpen} className="sd-formula-pop">
                    <strong>Quantitative Board Formulas</strong>
                    <p>
                      <b>Momentum:</b> Day return weighted by volume ratio vs 20-session average.
                    </p>
                    <p>
                      <b>Volume anomaly:</b> Latest session volume divided by 20-day mean volume.
                    </p>
                    <p>
                      <b>Relative strength:</b> Stock day % minus its sector average %. Not investment advice.
                    </p>
                  </Popover>
                </div>
                <Button variant="ghost" size="sm" onClick={() => onNavigate("screener")}>
                  Open Screener →
                </Button>
              </div>
            }
          />

          <div className="sd-sig-grid">
            <Card variant="flat">
              <div className="sd-mini-head">
                <strong>Momentum</strong>
                <Badge>Top 5</Badge>
              </div>
              <ul className="sd-mini-list num">
                {signalBoards.momentum.map((e) => (
                  <li key={e.row.stock.symbol}>
                    <button type="button" className="sd-mini-row" onClick={() => onOpenStock(e.row.stock.symbol)}>
                      <span>{tickerOf(e.row.stock.symbol)}</span>
                      <span className={dirClass(dirOf(e.row.pct))}>
                        {fmtDirPct(e.row.pct)} · {e.momentumScore !== null ? fmtNum(e.momentumScore, 1) : "—"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>

            <Card variant="flat">
              <div className="sd-mini-head">
                <strong>Volume Anomaly</strong>
                <Badge>Top 5</Badge>
              </div>
              <ul className="sd-mini-list num">
                {signalBoards.volAnomaly.map((e) => (
                  <li key={e.row.stock.symbol}>
                    <button type="button" className="sd-mini-row" onClick={() => onOpenStock(e.row.stock.symbol)}>
                      <span>{tickerOf(e.row.stock.symbol)}</span>
                      <span>
                        {e.volRatio !== null ? `${fmtNum(e.volRatio, 1)}x` : "—"} · {fmtDirPct(e.row.pct)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>

            <Card variant="flat">
              <div className="sd-mini-head">
                <strong>Relative Strength</strong>
                <Badge>Top 5</Badge>
              </div>
              <ul className="sd-mini-list num">
                {signalBoards.relStrength.map((e) => (
                  <li key={e.row.stock.symbol}>
                    <button type="button" className="sd-mini-row" onClick={() => onOpenStock(e.row.stock.symbol)}>
                      <span>{tickerOf(e.row.stock.symbol)}</span>
                      <span className={dirClass(dirOf(e.rsScore ?? 0))}>
                        {e.rsScore !== null ? fmtDirPct(e.rsScore) : "—"} vs sec
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </section>

        {/* Block 5: Market Breadth & Sector Rotation */}
        <section className="sd-home-block" aria-label="Market breadth and sector rotation">
          <SectionHeader
            title="Market Breadth &amp; Sector Rotation"
            description="Advance/decline distribution, moving-average participation, and sector dispersion across NIFTY 500."
            asOf={asOfLabel}
            source={sourceLabel}
            action={
              <Button variant="ghost" size="sm" onClick={() => onNavigate("markets")}>
                Full Breadth →
              </Button>
            }
          />

          <div className="ov-bottom-grid">
            <Card variant="flat" className="ov-breadth-panel">
              <div className="sd-mini-head">
                <strong>{live > 0 ? `${fmtNum(advances)} of ${fmtNum(live)} stocks advancing` : "NIFTY 500 Breadth"}</strong>
                <StatusPill tone={advances >= declines ? "up" : "down"}>{mood}</StatusPill>
              </div>

              <div className="breadth-bar" role="img" aria-label={`Advancers ${advances}, Unchanged ${unchanged}, Decliners ${declines}`}>
                <div className="breadth-adv" style={{ width: `${(advances / sum) * 100}%` }} />
                <div className="breadth-unch" style={{ width: `${(unchanged / sum) * 100}%` }} />
                <div className="breadth-dec" style={{ width: `${(declines / sum) * 100}%` }} />
              </div>

              <div className="ov-breadth-rows num">
                <div className="ov-b-row">
                  <span className="txt-up">▲ Advancing</span>
                  <strong>{fmtNum(animAdv)} ({fmtNum((advances / sum) * 100, 1)}%)</strong>
                </div>
                <div className="ov-b-row">
                  <span className="txt-flat">– Unchanged</span>
                  <strong>{fmtNum(unchanged)}</strong>
                </div>
                <div className="ov-b-row">
                  <span className="txt-down">▼ Declining</span>
                  <strong>{fmtNum(animDec)} ({fmtNum((declines / sum) * 100, 1)}%)</strong>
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
                  <span>Uptrend setups</span>
                  <strong className="txt-up">{fmtNum(growth)} →</strong>
                </button>
                <button type="button" className="ov-b-cell ov-b-btn" onClick={() => onNavigate("screener")}>
                  <span>Downtrend setups</span>
                  <strong className="txt-down">{fmtNum(sells)} →</strong>
                </button>
              </div>

              {breadthCurve.length >= 2 && (
                <div className="sd-breadth-curve">
                  <span className="muted small">30-session benchmark trajectory</span>
                  <Sparkline
                    hist={breadthCurve}
                    dir={dirOf((breadthCurve[breadthCurve.length - 1]?.[1] ?? 0) - (breadthCurve[0]?.[1] ?? 0))}
                  />
                </div>
              )}
            </Card>

            <Card variant="flat" className="ov-sectors-panel">
              <div className="sd-mini-head">
                <strong>Sector Rotation</strong>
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
            </Card>
          </div>
        </section>

        {/* Block 6: Cross-Asset & Market Context (News, Commodities & FX, F&O OI) */}
        <section className="sd-home-block" aria-label="Cross-asset and market context">
          <SectionHeader
            title="Cross-Asset &amp; Market Context"
            description="Google News RSS headlines, global commodities & FX, and NSE end-of-day F&O open interest."
            asOf={asOfLabel}
            source="Edge Proxy & NSE EOD"
            action={
              <Button variant="ghost" size="sm" onClick={() => onNavigate("news")}>
                All News →
              </Button>
            }
          />
          <div className="sd-p6-grid">
            <Card variant="flat">
              <div className="sd-mini-head">
                <strong>Market News</strong>
                <button type="button" className="link small" onClick={() => onNavigate("news")}>
                  View all →
                </button>
              </div>
              {marketNews.loading ? (
                <p className="muted small">Loading headlines…</p>
              ) : marketNews.unavailable || marketNews.items.length === 0 ? (
                <p className="muted small">
                  Google News RSS headlines load via <code>/api/news</code> on the live deployment.
                </p>
              ) : (
                <ul className="sd-mini-list">
                  {marketNews.items.slice(0, 4).map((n) => (
                    <li key={n.url} className="sd-p6-news-row">
                      <ExternalLink href={n.url}>{n.title}</ExternalLink>
                      <span className="muted small num">
                        {n.source} · {timeAgo(n.publishedAt, nowMs)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card variant="flat">
              <div className="sd-mini-head">
                <strong>Commodities &amp; FX</strong>
                <Badge>Yahoo · delayed</Badge>
              </div>
              {commodities.loading ? (
                <p className="muted small">Loading commodities &amp; FX…</p>
              ) : commodities.unavailable || commodities.items.length === 0 ? (
                <p className="muted small">
                  Gold, Silver, Crude, Natural Gas, Copper, and USD/INR load via <code>/api/quotes</code> on live deployment.
                </p>
              ) : (
                <ul className="sd-mini-list num">
                  {commodities.items.map((c) => (
                    <li key={c.key} className="sd-mini-row">
                      <span>
                        {c.label} <span className="muted small">({c.unit})</span>
                      </span>
                      <span>
                        {fmtNum(c.ltp, 2)}{" "}
                        <span className={dirClass(dirOf(c.changePct))}>{fmtDirPct(c.changePct)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card variant="flat">
              <div className="sd-mini-head">
                <strong>F&amp;O Open Interest</strong>
                <Badge>NSE EOD</Badge>
              </div>
              {fno.loading ? (
                <p className="muted small">Loading F&amp;O summary…</p>
              ) : fno.unavailable || !fno.data?.symbols ? (
                <p className="muted small">
                  NIFTY &amp; BANKNIFTY Call/Put OI and Put-Call Ratio update after NSE market close.
                </p>
              ) : (
                <div className="sd-mini-list num">
                  {(["NIFTY", "BANKNIFTY"] as const).map((sym) => {
                    const s = fno.data?.symbols?.[sym];
                    if (!s) return null;
                    return (
                      <div key={sym} className="sd-fno-card">
                        <div className="sd-mini-head">
                          <strong>{sym}</strong>
                          <Badge>PCR {s.pcr != null ? fmtNum(s.pcr, 2) : "—"}</Badge>
                        </div>
                        <div className="muted small">
                          Call {fmtCompact(s.callOi)} ({s.callOiChange != null ? `${s.callOiChange >= 0 ? "+" : "−"}${fmtCompact(Math.abs(s.callOiChange))}` : "—"}) · Put{" "}
                          {fmtCompact(s.putOi)} ({s.putOiChange != null ? `${s.putOiChange >= 0 ? "+" : "−"}${fmtCompact(Math.abs(s.putOiChange))}` : "—"})
                        </div>
                        {(s.topCallStrikes?.length || s.topPutStrikes?.length) ? (
                          <div className="muted small">
                            Top CE: {s.topCallStrikes?.map((st) => fmtNum(st.strike, 0)).join(", ") || "—"} · Top PE:{" "}
                            {s.topPutStrikes?.map((st) => fmtNum(st.strike, 0)).join(", ") || "—"}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        </section>
      </div>
    </div>
  );
}
