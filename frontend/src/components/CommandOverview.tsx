import { useState } from "react";
import { useAnimatedNumber } from "../hooks/useMotion";
import { fmtCrore, fmtINR, fmtPct, istTimestamp, tickerOf } from "../lib/format";
import { EVIDENCE_LABEL } from "../lib/quant";
import type { Evidence, FeedState, Row, WorkspaceView } from "../types/market";

function formatCountdown(sec: number | null | undefined): string | null {
  if (sec == null || sec <= 0) return null;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  return `${h}h ${m}m`;
}

export function CommandOverview({
  advances,
  declines,
  unchanged,
  avg,
  total,
  growth,
  sells,
  scored,
  nearHighs,
  nearLows,
  gainers,
  losers,
  active,
  sectors,
  evidence,
  feed,
  onSelectStock,
  onWorkbenchStock,
  onDrillSector,
  onNavigate,
}: {
  advances: number;
  declines: number;
  unchanged: number;
  avg: number | null;
  total: number;
  growth: number;
  sells: number;
  scored: number;
  nearHighs: Row[];
  nearLows: Row[];
  gainers: Row[];
  losers: Row[];
  active: Row[];
  sectors: { name: string; avg: number | null; count: number; advPct: number }[];
  evidence: Evidence;
  feed: FeedState;
  onSelectStock: (symbol: string) => void;
  onWorkbenchStock: (symbol: string) => void;
  onDrillSector: (sector: string, target: "heatmap" | "screener") => void;
  onNavigate: (view: WorkspaceView) => void;
}) {
  const [activityTab, setActivityTab] = useState<"gainers" | "losers" | "turnover" | "highs">("gainers");

  const live = advances + declines + unchanged;
  const sum = Math.max(1, live);

  const animLive = Math.round(useAnimatedNumber(live));
  const animAdv = Math.round(useAnimatedNumber(advances));
  const animDec = Math.round(useAnimatedNumber(declines));
  const animGrowth = Math.round(useAnimatedNumber(growth));
  const animSells = Math.round(useAnimatedNumber(sells));
  const animScored = Math.round(useAnimatedNumber(scored));
  const animHighs = Math.round(useAnimatedNumber(nearHighs.length));
  const animLows = Math.round(useAnimatedNumber(nearLows.length));
  const animAvg = useAnimatedNumber(avg ?? 0);

  const mood =
    live === 0
      ? "Awaiting session feed"
      : advances / sum >= 0.65
        ? "Broad Rally"
        : advances / sum >= 0.52
          ? "Leaning Positive"
          : advances / sum >= 0.42
            ? "Mixed Session"
            : advances / sum >= 0.25
              ? "Leaning Negative"
              : "Broad Sell-off";

  const quoteTs = feed.lastQuoteAt || feed.updatedAt;
  const nextOpen = !feed.marketOpen ? formatCountdown(feed.session?.secondsUntilOpen) : null;
  const advShare = ((advances / sum) * 100).toFixed(1);
  const decShare = ((declines / sum) * 100).toFixed(1);
  const adRatio = declines > 0 ? (advances / declines).toFixed(2) : advances > 0 ? "∞" : "—";

  const maxSectorAbs = Math.max(1, ...sectors.map((s) => Math.abs(s.avg ?? 0)));

  const deskRows =
    activityTab === "gainers"
      ? gainers
      : activityTab === "losers"
        ? losers
        : activityTab === "turnover"
          ? active
          : [...nearHighs.slice(0, 4), ...nearLows.slice(0, 4)];

  return (
    <div className="overview-stack">
      {/* Top Command Header */}
      <section className="cmd-hero hero-enter" aria-label="Market Intelligence Command Header">
        <div className="cmd-hero-copy">
          <div className="eyebrow-row">
            <span className={`status-led ${!feed.marketOpen ? "led-amber" : feed.freshness === "stale" ? "led-red" : "led-mint"}`} />
            <span className="eyebrow">SIGNALDESK TERMINAL · NIFTY 500 INTELLIGENCE</span>
          </div>
          <h1>Indian equity context, grounded in real timestamps.</h1>
          <p className="hero-sub">
            Live NSE / Fyers / delayed Yahoo quote provenance paired with 500-stock sector breadth, daily technical analytics, and verifiable historical backtests—zero fabricated scores.
          </p>
          <div className="cmd-hero-cta">
            <button className="btn-mint" onClick={() => onNavigate("heatmap")}>
              Open Sector Heatmap
            </button>
            <button className="btn-surface" onClick={() => onNavigate("workbench")}>
              Chart Workbench
            </button>
            <button className="btn-surface" onClick={() => onNavigate("screener")}>
              Pro Screener
            </button>
          </div>
        </div>

        <div className="session-card">
          <div className="session-card-head">
            <span className="session-kicker">MARKET SESSION TELEMETRY</span>
            <span className={`fresh-badge ${!feed.marketOpen ? "fresh-cached" : feed.delayed ? "fresh-delayed" : "fresh-live"}`}>
              {feed.marketOpen ? (feed.delayed ? "DELAYED FEED" : "SESSION LIVE") : "SESSION CLOSED"}
            </span>
          </div>
          <div className="session-mood-row">
            <span className="session-mood">{mood}</span>
            <span className={`session-avg mono ${avg === null ? "" : avg >= 0 ? "txt-up" : "txt-down"}`}>
              {avg === null ? "—" : fmtPct(animAvg)}
            </span>
          </div>
          <div className="session-meta-grid mono">
            <div>
              <span>Priced</span>
              <strong>
                {animLive} / {total}
              </strong>
            </div>
            <div>
              <span>A/D Ratio</span>
              <strong>{adRatio}</strong>
            </div>
            <div>
              <span>Last Quote</span>
              <strong>{quoteTs > 0 ? `${istTimestamp(quoteTs)} IST` : "Pending"}</strong>
            </div>
            <div>
              <span>{nextOpen ? "Next Open" : "Evidence"}</span>
              <strong>{nextOpen ? `in ${nextOpen}` : EVIDENCE_LABEL[evidence]}</strong>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Command Grid: Breadth & Highs (7 cols) + Sector Rotation Matrix (5 cols) */}
      <section className="cmd-grid" aria-label="Market Breadth and Sector Rotation">
        <article className="panel cmd-breadth">
          <div className="panel-head-row">
            <div>
              <span className="eyebrow-muted">UNIVERSE BREADTH HISTOGRAM</span>
              <h2 className="panel-title">NIFTY 500 Advance / Decline Matrix</h2>
            </div>
            <span className="mono small muted">{animScored} fully scored</span>
          </div>

          <div className="breadth-vis">
            <div className="breadth-bar-lg" role="img" aria-label={`${advances} advancing, ${unchanged} unchanged, ${declines} declining`}>
              <div className="breadth-adv" style={{ width: `${(advances / sum) * 100}%` }} />
              <div className="breadth-unch" style={{ width: `${(unchanged / sum) * 100}%` }} />
              <div className="breadth-dec" style={{ width: `${(declines / sum) * 100}%` }} />
            </div>
            <div className="breadth-labels mono">
              <span className="txt-up">
                <strong>{animAdv}</strong> Advancing ({advShare}%)
              </span>
              <span className="muted">
                <strong>{unchanged}</strong> Flat
              </span>
              <span className="txt-down">
                <strong>{animDec}</strong> Declining ({decShare}%)
              </span>
            </div>
          </div>

          <div className="breadth-kpis">
            <button className="bkpi" onClick={() => setActivityTab("highs")} title="Show stocks within 1% of their 52-week high">
              <span className="bkpi-l">Near 52W High</span>
              <strong className="mono txt-up">{animHighs}</strong>
            </button>
            <button className="bkpi" onClick={() => setActivityTab("highs")} title="Show stocks within 1% of their 52-week low">
              <span className="bkpi-l">Near 52W Low</span>
              <strong className="mono txt-down">{animLows}</strong>
            </button>
            <button className="bkpi" onClick={() => onNavigate("screener")}>
              <span className="bkpi-l">Buy Setups</span>
              <strong className="mono txt-mint">{animGrowth}</strong>
            </button>
            <button className="bkpi" onClick={() => onNavigate("screener")}>
              <span className="bkpi-l">Sell Alerts</span>
              <strong className="mono txt-amber">{animSells}</strong>
            </button>
          </div>
        </article>

        <article className="panel cmd-sectors">
          <div className="panel-head-row">
            <div>
              <span className="eyebrow-muted">ROTATION HEAT</span>
              <h2 className="panel-title">Sector Performance</h2>
            </div>
            <button className="link-mint small" onClick={() => onNavigate("heatmap")}>
              Full Heatmap →
            </button>
          </div>
          <ul className="rotation-list">
            {sectors.map((s) => (
              <li key={s.name}>
                <button
                  className="rotation-row"
                  onClick={() => onDrillSector(s.name, "heatmap")}
                  title={`${s.name} (${s.count} stocks · ${s.advPct.toFixed(0)}% advancing) — drill into heatmap`}
                >
                  <div className="rotation-meta">
                    <span className="rotation-name">{s.name}</span>
                    <span className="rotation-sub mono">
                      {s.count} · {s.advPct.toFixed(0)}% adv
                    </span>
                  </div>
                  <div className="rotation-track">
                    <span className="sbar-mid" />
                    {s.avg !== null && (
                      <span
                        className={`sbar-fill ${s.avg >= 0 ? "sbar-up" : "sbar-down"}`}
                        style={
                          s.avg >= 0
                            ? { left: "50%", width: `${Math.min(50, (s.avg / maxSectorAbs) * 50)}%` }
                            : { right: "50%", width: `${Math.min(50, (-s.avg / maxSectorAbs) * 50)}%` }
                        }
                      />
                    )}
                  </div>
                  <span className={`rotation-val mono ${s.avg === null ? "" : s.avg >= 0 ? "txt-up" : "txt-down"}`}>
                    {s.avg === null ? "—" : fmtPct(s.avg)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </article>
      </section>

      {/* Interactive Market Activity Desk */}
      <section className="panel" data-reveal="" aria-label="Market movers and turnover">
        <div className="panel-head-row">
          <div>
            <span className="eyebrow-muted">LIVE ACTIVITY DESK</span>
            <h2 className="panel-title">Notable Session Moves</h2>
          </div>
          <div className="seg" role="tablist" aria-label="Market activity lists">
            <button role="tab" aria-selected={activityTab === "gainers"} className={activityTab === "gainers" ? "seg-on" : ""} onClick={() => setActivityTab("gainers")}>
              Top Gainers
            </button>
            <button role="tab" aria-selected={activityTab === "losers"} className={activityTab === "losers" ? "seg-on" : ""} onClick={() => setActivityTab("losers")}>
              Top Losers
            </button>
            <button role="tab" aria-selected={activityTab === "turnover"} className={activityTab === "turnover" ? "seg-on" : ""} onClick={() => setActivityTab("turnover")}>
              Highest Turnover
            </button>
            <button role="tab" aria-selected={activityTab === "highs"} className={activityTab === "highs" ? "seg-on" : ""} onClick={() => setActivityTab("highs")}>
              52W Extremes ({nearHighs.length + nearLows.length})
            </button>
          </div>
        </div>

        <div className="desk-grid">
          {deskRows.length === 0 ? (
            <div className="muted small">Waiting for quote feed to populate session movers.</div>
          ) : (
            deskRows.map((r) => {
              const up = r.pct >= 0;
              return (
                <div key={r.stock.symbol} className="desk-row">
                  <button className="desk-main" onClick={() => onSelectStock(r.stock.symbol)}>
                    <div className="desk-id">
                      <span className="desk-sym mono">{tickerOf(r.stock.symbol)}</span>
                      <span className="desk-name">{r.stock.name}</span>
                    </div>
                    <div className="desk-metrics mono">
                      <span>₹{fmtINR(r.price)}</span>
                      <span className={up ? "txt-up" : "txt-down"}>{fmtPct(r.pct)}</span>
                    </div>
                  </button>
                  <div className="desk-sub mono">
                    <span>{r.stock.sector}</span>
                    <span>{activityTab === "turnover" ? fmtCrore(r.price * (r.quote?.volume ?? 0)) : r.signal ? `Q${r.signal.score}` : "—"}</span>
                    <button className="link-mint" onClick={() => onWorkbenchStock(r.stock.symbol)} title="Inspect in Chart Workbench">
                      Chart ↗
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Terminal Capabilities Showcase */}
      <section className="cap-grid" data-reveal="" aria-label="SignalDesk terminal capabilities">
        <button className="cap-card" onClick={() => onNavigate("heatmap")}>
          <span className="eyebrow-muted">01 · MARKET STRUCTURE</span>
          <h3>Interactive NIFTY 500 Heatmap</h3>
          <p>Clustered by sector with diverging return intensity, RSI/Score overlays, honest turnover sizing, and instant drill-down.</p>
        </button>
        <button className="cap-card" onClick={() => onNavigate("workbench")}>
          <span className="eyebrow-muted">02 · TECHNICAL TERMINAL</span>
          <h3>Multi-Mode Chart Workbench</h3>
          <p>Area &amp; OHLC daily range bars, SMA 20/50 overlays, Chandelier exit stops, normalized peer comparison, and fullscreen mode.</p>
        </button>
        <button className="cap-card" onClick={() => onNavigate("screener")}>
          <span className="eyebrow-muted">03 · QUANT DISCOVERY</span>
          <h3>Pro Screener &amp; Multi-Compare</h3>
          <p>Filter 500 NSE stocks by RSI thresholds, moving averages, and signals; save screens; compare 4 stocks; export CSV.</p>
        </button>
        <button className="cap-card" onClick={() => onNavigate("research")}>
          <span className="eyebrow-muted">04 · EMPIRICAL RIGOUR</span>
          <h3>10-Day Signal Track Record</h3>
          <p>Inspect real historical 10-day excess return vs the market alongside live pipeline freshness telemetry.</p>
        </button>
      </section>
    </div>
  );
}
