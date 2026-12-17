import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { groupOf, INDICES } from "../data/universe";
import { useClock } from "../hooks/useClock";
import { useCommodities, useFnoOi, useMarketNews } from "../hooks/useMarketModules";
import { dirClass, dirOf, fmtCompact, fmtCurrency, fmtDirPct, fmtNum, istTimestamp, tickerOf, timeAgo } from "../lib/format";
import { formatEodBadge, quoteSourceName } from "../lib/freshness";
import type { Analytics, FeedState, Quote, Row } from "../types/market";
import { ExternalLink } from "./Button";

interface SectorStat {
  name: string;
  avg: number;
  count: number;
  up: number;
  down: number;
}

function slugifySector(name: string): string {
  return name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function indexMood(key: string, q: Quote | undefined): { label: string; tone: "up" | "down" | "flat" } {
  if (!q) return { label: "Waiting", tone: "flat" };
  if (key === "INDIAVIX") {
    if (q.ltp < 14) return { label: "Calm", tone: "up" };
    if (q.ltp < 20) return { label: "Moderate", tone: "flat" };
    return { label: "Elevated", tone: "down" };
  }
  if (q.changePct >= 0.4) return { label: "Positive", tone: "up" };
  if (q.changePct <= -0.4) return { label: "Weak", tone: "down" };
  return { label: "Flat", tone: "flat" };
}

function sessionBias(advPct: number, total: number): string {
  if (total === 0) return "Waiting for prices";
  if (advPct >= 65) return "Broad advance";
  if (advPct >= 54) return "Constructive";
  if (advPct >= 46) return "Mixed";
  if (advPct >= 35) return "Soft";
  return "Broad decline";
}

function buildMoverNote(row: Row, ana: Analytics | undefined): string {
  const q = row.quote;
  if (!q) return "Waiting for quote";
  const parts: string[] = [];
  if (q.prevClose > 0 && q.open > 0) {
    const gapPct = ((q.open - q.prevClose) / q.prevClose) * 100;
    if (gapPct >= 1.0) parts.push("Opened above prev close");
    else if (gapPct <= -1.0) parts.push("Opened below prev close");
  }
  if (q.high > q.low) {
    const pos = (q.ltp - q.low) / (q.high - q.low);
    if (pos >= 0.82) parts.push("near session high");
    else if (pos <= 0.18) parts.push("near session low");
  }
  const avgVol = ana?.avgVol20 ?? 0;
  if (avgVol > 0 && q.volume > 0) {
    const ratio = q.volume / avgVol;
    if (ratio >= 1.5) parts.push(`volume ${ratio.toFixed(1)}x 20d avg`);
  }
  const h52 = q.y52h ?? ana?.hi52 ?? 0;
  const l52 = q.y52l ?? ana?.lo52 ?? 0;
  if (h52 > 0 && (h52 - q.ltp) / h52 <= 0.02) parts.push("within 2% of 52W high");
  else if (l52 > 0 && (q.ltp - l52) / l52 <= 0.02) parts.push("within 2% of 52W low");

  if (parts.length === 0) {
    return q.changePct >= 0 ? `Up ${q.changePct.toFixed(2)}% on the session` : `Down ${Math.abs(q.changePct).toFixed(2)}% on the session`;
  }
  return parts.join(" · ");
}

function MiniSparkline({ points, tone }: { points: [number, number][]; tone: "up" | "down" | "flat" }) {
  const slice = points.slice(-30);
  if (slice.length < 2) {
    return <div className="mk-spark-empty" aria-hidden="true" />;
  }
  const vals = slice.map((p) => p[1]);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = Math.max(0.0001, hi - lo);
  const w = 120;
  const h = 32;
  const d = vals
    .map((v, i) => {
      const x = (i / (vals.length - 1)) * w;
      const y = h - 3 - ((v - lo) / span) * (h - 6);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const stroke = tone === "up" ? "var(--up)" : tone === "down" ? "var(--down)" : "var(--accent)";
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mk-spark" aria-hidden="true">
      <path d={d} fill="none" stroke={stroke} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MarketsPage({
  quotes,
  analytics,
  rows,
  advances,
  declines,
  unchanged,
  total,
  nearHighs,
  nearLows,
  gainers,
  losers,
  feed,
  onOpenStock,
  onEnsureHistory,
}: {
  quotes: Record<string, Quote>;
  analytics: Record<string, Analytics>;
  rows: Row[];
  advances: number;
  declines: number;
  unchanged: number;
  total: number;
  nearHighs: number;
  nearLows: number;
  gainers: Row[];
  losers: Row[];
  feed: FeedState;
  onOpenStock: (symbol: string) => void;
  onEnsureHistory: (symbol: string) => Promise<void>;
}) {
  const nowMs = useClock();
  const [moverTab, setMoverTab] = useState<"gainers" | "losers" | "volume">("gainers");
  const commodities = useCommodities();
  const fno = useFnoOi();
  const marketNews = useMarketNews();

  // Ensure index sparklines load from /data/history/<INDEX>.json or /api/history fallback
  useEffect(() => {
    for (const idx of INDICES) {
      if (!analytics[idx.key]?.hist?.length) {
        void onEnsureHistory(idx.key).catch(() => undefined);
      }
    }
  }, [analytics, onEnsureHistory]);

  const pricedCount = advances + declines + unchanged;
  const advPct = pricedCount > 0 ? (advances / pricedCount) * 100 : 0;
  const decPct = pricedCount > 0 ? (declines / pricedCount) * 100 : 0;
  const unchPct = pricedCount > 0 ? (unchanged / pricedCount) * 100 : 0;
  const adRatio = declines > 0 ? (advances / declines).toFixed(2) : advances > 0 ? "∞" : "—";

  const asOfStamp = feed.eodMeta?.asOf
    ? formatEodBadge(feed.eodMeta)
    : feed.lastQuoteAt > 0
      ? `${istTimestamp(feed.lastQuoteAt)} IST`
      : "Waiting for feed";
  const sourceLabel = feed.source === "nse_eod" || !feed.marketOpen ? "NSE end-of-day files" : quoteSourceName(feed.source);

  const unusualVolume = useMemo(() => {
    return rows
      .filter((r) => {
        const vol = r.quote?.volume ?? 0;
        const avg = analytics[r.stock.symbol]?.avgVol20 ?? 0;
        return vol > 0 && avg > 0;
      })
      .map((r) => ({
        row: r,
        ratio: (r.quote?.volume ?? 0) / (analytics[r.stock.symbol]?.avgVol20 ?? 1),
      }))
      .sort((a, b) => b.ratio - a.ratio)
      .slice(0, 10);
  }, [rows, analytics]);

  const { sectors, within2PctHigh, within2PctLow } = useMemo(() => {
    const map = new Map<string, { sum: number; priced: number; count: number; up: number; down: number }>();
    let hi2 = 0;
    let lo2 = 0;
    for (const r of rows) {
      const sec = groupOf(r.stock);
      const bucket = map.get(sec) ?? { sum: 0, priced: 0, count: 0, up: 0, down: 0 };
      bucket.count += 1;
      if (r.quote) {
        bucket.sum += r.pct;
        bucket.priced += 1;
        if (r.pct > 0) bucket.up += 1;
        else if (r.pct < 0) bucket.down += 1;
        const h52 = r.quote.y52h ?? analytics[r.stock.symbol]?.hi52 ?? 0;
        const l52 = r.quote.y52l ?? analytics[r.stock.symbol]?.lo52 ?? 0;
        if (h52 > 0 && (h52 - r.price) / h52 <= 0.02) hi2 += 1;
        if (l52 > 0 && (r.price - l52) / l52 <= 0.02) lo2 += 1;
      }
      map.set(sec, bucket);
    }
    const secList: SectorStat[] = Array.from(map.entries())
      .map(([name, b]) => ({
        name,
        avg: b.priced > 0 ? b.sum / b.priced : 0,
        count: b.count,
        up: b.up,
        down: b.down,
      }))
      .sort((a, b) => b.avg - a.avg);
    return {
      sectors: secList,
      within2PctHigh: hi2 || nearHighs,
      within2PctLow: lo2 || nearLows,
    };
  }, [rows, analytics, nearHighs, nearLows]);

  const topGainers = gainers.slice(0, 10);
  const topLosers = losers.slice(0, 10);
  const bestSectors = sectors.slice(0, 4);
  const worstSectors = [...sectors].reverse().slice(0, 4);

  const activeMovers: { row: Row; badge: string }[] =
    moverTab === "gainers"
      ? topGainers.map((r) => ({ row: r, badge: fmtDirPct(r.pct) }))
      : moverTab === "losers"
        ? topLosers.map((r) => ({ row: r, badge: fmtDirPct(r.pct) }))
        : unusualVolume.map(({ row, ratio }) => ({ row, badge: `${ratio.toFixed(1)}x` }));

  return (
    <div className="mk-wrap">
      <header className="ov-header">
        <div className="ov-header-left">
          <span className="section-eyebrow">MARKETS · {sourceLabel.toUpperCase()}</span>
          <h1 className="ov-title">Indian markets, <em>today.</em></h1>
          <p className="ov-subtitle">
            {fmtNum(pricedCount)} of {fmtNum(total)} NIFTY 500 stocks priced · {asOfStamp} · Source: {sourceLabel}.
          </p>
        </div>
        <div className="ov-header-cta">
          <Link to="/heatmap" className="btn btn-primary btn-md">
            Open Heatmap
          </Link>
          <Link to="/screener" className="btn btn-secondary btn-md">
            Stock Screener
          </Link>
        </div>
      </header>

      {/* Index Strip Cards */}
      <section aria-label="Indian market indices">
        <div className="mk-index-grid">
          {INDICES.map(({ key, label }) => {
            const q = quotes[key];
            const d = dirOf(q?.changePct ?? 0);
            const mood = indexMood(key, q);
            const hist = analytics[key]?.hist ?? [];
            return (
              <article key={key} className="panel mk-index-card">
                <div className="mk-index-head">
                  <strong>{label}</strong>
                  <span className={`mk-mood mk-mood-${mood.tone}`}>{mood.label}</span>
                </div>
                <div className="mk-index-val num">{q ? fmtNum(q.ltp, 2) : "—"}</div>
                <div className={`mk-index-chg num ${q ? dirClass(d) : "muted"}`}>
                  {q ? `${fmtDirPct(q.changePct)} (${q.change >= 0 ? "+" : ""}${fmtNum(q.change, 2)} pts)` : "No EOD file"}
                </div>
                <MiniSparkline points={hist} tone={d} />
                <div className="mk-index-foot">
                  <span className="muted small">{q ? quoteSourceName(q.source, q.exchange) : "BSE index"}</span>
                  <Link to="/heatmap" className="link small">
                    View heatmap →
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Breadth + Sector Rotation Strip */}
      <div className="mk-two-col">
        <section className="panel mk-breadth-panel" aria-label="NIFTY 500 Market Breadth">
          <div className="ov-panel-head">
            <div>
              <h2 className="panel-title">Market Breadth</h2>
              <p className="muted small">
                {asOfStamp} · {sourceLabel}
              </p>
            </div>
            <span className="mk-bias-pill">{sessionBias(advPct, pricedCount)}</span>
          </div>

          <div className="breadth-bar" aria-label="Advance decline bar">
            <span className="breadth-adv" style={{ width: `${advPct}%` }} />
            <span className="breadth-unch" style={{ width: `${unchPct}%` }} />
            <span className="breadth-dec" style={{ width: `${decPct}%` }} />
          </div>

          <div className="mk-breadth-stats num">
            <div>
              <span className="muted small">Advancers</span>
              <strong className="txt-up">{fmtNum(advances)} ({advPct.toFixed(1)}%)</strong>
            </div>
            <div>
              <span className="muted small">Decliners</span>
              <strong className="txt-down">{fmtNum(declines)} ({decPct.toFixed(1)}%)</strong>
            </div>
            <div>
              <span className="muted small">Unchanged</span>
              <strong>{fmtNum(unchanged)}</strong>
            </div>
            <div>
              <span className="muted small">A/D Ratio</span>
              <strong>{adRatio}</strong>
            </div>
            <div>
              <span className="muted small">Within 2% of 52W High</span>
              <strong className="txt-up">{fmtNum(within2PctHigh)}</strong>
            </div>
            <div>
              <span className="muted small">Within 2% of 52W Low</span>
              <strong className="txt-down">{fmtNum(within2PctLow)}</strong>
            </div>
          </div>
        </section>

        <section className="panel mk-sector-panel" aria-label="Sector Leaders and Laggards">
          <div className="ov-panel-head">
            <div>
              <h2 className="panel-title">Best &amp; Worst Sectors</h2>
              <p className="muted small">Equal-weighted average session move · {asOfStamp}</p>
            </div>
            <Link to="/heatmap" className="link small">
              Full treemap →
            </Link>
          </div>
          <div className="mk-sector-cols">
            <div>
              <h3 className="mk-subhead txt-up">Leading</h3>
              <ul className="mk-sector-list">
                {bestSectors.map((s) => (
                  <li key={s.name}>
                    <Link to={`/heatmap/sector/${slugifySector(s.name)}`}>
                      <span>{s.name}</span>
                      <span className="muted small num">{s.up}↑ {s.down}↓</span>
                      <span className={`num ${dirClass(dirOf(s.avg))}`}>{fmtDirPct(s.avg)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="mk-subhead txt-down">Lagging</h3>
              <ul className="mk-sector-list">
                {worstSectors.map((s) => (
                  <li key={s.name}>
                    <Link to={`/heatmap/sector/${slugifySector(s.name)}`}>
                      <span>{s.name}</span>
                      <span className="muted small num">{s.up}↑ {s.down}↓</span>
                      <span className={`num ${dirClass(dirOf(s.avg))}`}>{fmtDirPct(s.avg)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>

      {/* Top Movers: 10 Gainers, 10 Losers, 10 Unusual Volume */}
      <section className="panel" aria-label="Top Movers">
        <div className="ov-panel-head">
          <div>
            <h2 className="panel-title">Top Movers (NIFTY 500)</h2>
            <p className="muted small">Data-generated session context · {asOfStamp} · {sourceLabel}</p>
          </div>
          <div className="seg seg-small" role="tablist" aria-label="Mover category">
            <button
              type="button"
              role="tab"
              aria-selected={moverTab === "gainers"}
              className={moverTab === "gainers" ? "seg-on" : ""}
              onClick={() => setMoverTab("gainers")}
            >
              Gainers (10)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={moverTab === "losers"}
              className={moverTab === "losers" ? "seg-on" : ""}
              onClick={() => setMoverTab("losers")}
            >
              Losers (10)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={moverTab === "volume"}
              className={moverTab === "volume" ? "seg-on" : ""}
              onClick={() => setMoverTab("volume")}
            >
              Unusual Volume (10)
            </button>
          </div>
        </div>

        <div className="mk-movers-grid">
          {activeMovers.map(({ row, badge }) => {
            const d = dirOf(row.pct);
            return (
              <button
                key={row.stock.symbol}
                type="button"
                className="mk-mover-row"
                onClick={() => onOpenStock(row.stock.symbol)}
              >
                <div className="mk-mover-top">
                  <span className="mk-mover-sym">{tickerOf(row.stock.symbol)}</span>
                  <span className="mk-mover-price num">{row.quote ? fmtCurrency(row.price) : "—"}</span>
                  <span className={`mk-mover-badge num ${moverTab === "volume" ? "txt-accent" : dirClass(d)}`}>{badge}</span>
                </div>
                <div className="mk-mover-note muted small">{buildMoverNote(row, analytics[row.stock.symbol])}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact Heatmap Preview */}
      <section className="panel" aria-label="Sector Heatmap Preview">
        <div className="ov-panel-head">
          <div>
            <h2 className="panel-title">NIFTY 500 Sector Snapshot</h2>
            <p className="muted small">Click any sector to explore its stocks · {asOfStamp}</p>
          </div>
          <Link to="/heatmap" className="btn btn-ghost">
            Open full heatmap →
          </Link>
        </div>
        <div className="mk-hm-preview">
          {sectors.slice(0, 12).map((s) => {
            const tone = s.avg >= 0.4 ? "up" : s.avg <= -0.4 ? "down" : "flat";
            return (
              <Link key={s.name} to={`/heatmap/sector/${slugifySector(s.name)}`} className={`mk-hm-tile mk-hm-${tone}`}>
                <span className="mk-hm-name">{s.name}</span>
                <strong className="num">{fmtDirPct(s.avg)}</strong>
                <span className="small num">{s.up}↑ · {s.down}↓ ({s.count})</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Commodities & FX, F&O Open Interest, and Market News */}
      <section id="commodities" className="panel mk-guide" aria-label="Commodities and FX">
        <div className="mk-sec-head">
          <h2>Commodities &amp; FX</h2>
          <span className="muted small">Yahoo · delayed · 5m edge cache</span>
        </div>
        {commodities.loading ? (
          <p className="muted small">Loading commodities &amp; FX…</p>
        ) : commodities.unavailable || commodities.items.length === 0 ? (
          <p className="muted small">
            Gold, Silver, WTI Crude, Brent Crude, Natural Gas, Copper, and USD/INR load via <code>/api/quotes?group=commodities</code> on the live deployment.
          </p>
        ) : (
          <div className="mk-idx-grid">
            {commodities.items.map((c) => {
              const d = dirOf(c.changePct);
              return (
                <div key={c.key} className="mk-idx-card">
                  <div className="mk-idx-top">
                    <span className="mk-idx-name">{c.label}</span>
                    <span className="muted small">{c.unit}</span>
                  </div>
                  <div className="mk-idx-val num">{fmtNum(c.ltp, 2)}</div>
                  <div className={`mk-idx-chg num ${dirClass(d)}`}>{fmtDirPct(c.changePct)}</div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section id="fno" className="panel mk-guide" aria-label="F&O Open Interest">
        <div className="mk-sec-head">
          <h2>F&amp;O Open Interest (NSE EOD)</h2>
          <span className="muted small">{fno.data?.asOf ? `As of ${fno.data.asOf}` : "Updated after market close"}</span>
        </div>
        {fno.loading ? (
          <p className="muted small">Loading F&amp;O summary…</p>
        ) : fno.unavailable || !fno.data?.symbols ? (
          <p className="muted small">
            NIFTY &amp; BANKNIFTY Call OI, Put OI, Put-Call Ratio, and top strikes update from official NSE F&amp;O bhavcopy archives after market close.
          </p>
        ) : (
          <div className="mk-guide-grid">
            {(["NIFTY", "BANKNIFTY"] as const).map((sym) => {
              const s = fno.data?.symbols?.[sym];
              if (!s) return null;
              return (
                <div key={sym} className="mk-idx-card">
                  <div className="mk-idx-top">
                    <span className="mk-idx-name">{sym}</span>
                    <span className="mk-mood mk-mood-flat">PCR {s.pcr != null ? fmtNum(s.pcr, 2) : "—"}</span>
                  </div>
                  <div className="muted small num" style={{ marginTop: 4 }}>
                    Call OI {fmtCompact(s.callOi)} ({s.callOiChange != null ? `${s.callOiChange >= 0 ? "+" : "−"}${fmtCompact(Math.abs(s.callOiChange))}` : "—"}) · Put OI{" "}
                    {fmtCompact(s.putOi)} ({s.putOiChange != null ? `${s.putOiChange >= 0 ? "+" : "−"}${fmtCompact(Math.abs(s.putOiChange))}` : "—"})
                  </div>
                  {(s.topCallStrikes?.length || s.topPutStrikes?.length) ? (
                    <div className="muted small num" style={{ marginTop: 6 }}>
                      Top Call strikes: {s.topCallStrikes?.map((st) => `${fmtNum(st.strike, 0)} (${fmtCompact(st.oi)})`).join(" · ") || "—"}
                      <br />
                      Top Put strikes: {s.topPutStrikes?.map((st) => `${fmtNum(st.strike, 0)} (${fmtCompact(st.oi)})`).join(" · ") || "—"}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section id="news" className="panel mk-guide" aria-label="Market News">
        <div className="mk-sec-head">
          <h2>Market Headlines</h2>
          <Link to="/news" className="mk-idx-link">
            All headlines →
          </Link>
        </div>
        {marketNews.loading ? (
          <p className="muted small">Loading headlines…</p>
        ) : marketNews.unavailable || marketNews.items.length === 0 ? (
          <p className="muted small">Headlines from Google News load via <code>/api/news</code> on live deployment. Caveat Emptor does not edit or endorse them.</p>
        ) : (
          <ul className="news-list">
            {marketNews.items.slice(0, 6).map((n) => (
              <li key={n.url}>
                <ExternalLink href={n.url}>{n.title}</ExternalLink>
                <span className="muted small num">
                  {n.source} · {timeAgo(n.publishedAt, nowMs)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* At a glance + How to read + Plain-language FAQ */}
      <section className="panel mk-guide" aria-label="How to read Indian Markets Today">
        <div className="mk-guide-grid">
          <div>
            <h2 className="panel-title">At a glance</h2>
            <dl className="mk-glance-dl">
              <div>
                <dt>Universe</dt>
                <dd>{fmtNum(total)} NIFTY 500 constituents</dd>
              </div>
              <div>
                <dt>Data source</dt>
                <dd>{sourceLabel}</dd>
              </div>
              <div>
                <dt>As of</dt>
                <dd className="num">{asOfStamp}</dd>
              </div>
              <div>
                <dt>Breadth bias</dt>
                <dd>{sessionBias(advPct, pricedCount)}</dd>
              </div>
              <div>
                <dt>Volume baseline</dt>
                <dd>Full-day volume vs. 20-session daily average</dd>
              </div>
            </dl>
          </div>

          <div>
            <h2 className="panel-title">How to read this page</h2>
            <p className="muted">
              Start with the <strong>Index Cards</strong> to see headline direction and India VIX volatility regime. Check{" "}
              <strong>Market Breadth</strong> next: when indices rise on narrow breadth (A/D ratio below 1.0), gains are concentrated
              in a handful of heavyweights; broad participation shows in both advancers and near-52-week highs. Use{" "}
              <strong>Unusual Volume</strong> to spot stocks trading well above their 20-day average turnover.
            </p>
            <p className="muted small" style={{ marginTop: 10 }}>
              Caveat Emptor is not registered with SEBI as an investment adviser or research analyst. Nothing on this site is investment
              advice or a recommendation to buy or sell any security.
            </p>
          </div>
        </div>

        <div className="mk-faq">
          <h2 className="panel-title">Frequently asked questions</h2>
          <details className="privacy-details">
            <summary>Why is Sensex sometimes waiting in end-of-day mode?</summary>
            <p className="muted small">
              Caveat Emptor&apos;s static end-of-day archive pulls official NSE index close files, which cover NSE indices (Nifty 50,
              Bank Nifty, Fin Nifty, Midcap Select, Nifty IT, India VIX). Sensex is a BSE index and updates when a live feed is connected.
            </p>
          </details>
          <details className="privacy-details">
            <summary>How is Unusual Volume calculated?</summary>
            <p className="muted small">
              Each stock&apos;s session volume is divided by its 20-session average daily volume computed from historical NSE bhavcopy
              files. A reading of 3.0x means 3 times the typical daily volume.
            </p>
          </details>
          <details className="privacy-details">
            <summary>What do &ldquo;Within 2% of 52W High / Low&rdquo; mean?</summary>
            <p className="muted small">
              It counts how many NIFTY 500 stocks closed within 2% of their trailing 250-session high or low, helping gauge breakout vs.
              breakdown participation.
            </p>
          </details>
          <details className="privacy-details">
            <summary>Are the one-line notes next to movers news headlines?</summary>
            <p className="muted small">
              No. Every note is generated deterministically from price, gap from previous close, intraday range position, 52-week
              proximity, and 20-day volume ratio.
            </p>
          </details>
        </div>
      </section>
    </div>
  );
}
