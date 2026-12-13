import { INDICES } from "../data/universe";
import { ago, fmtINR, fmtPct, istTimestamp, tickerOf } from "../lib/format";
import { classifyQuoteFreshness, quoteSourceName } from "../lib/freshness";
import type { ConnStatus, FeedState, Quote, Row, ThemeMode, WorkspaceView } from "../types/market";
import { BrandLogo, NavIcon, type NavIconName } from "./BrandPrimitives";

export function FeedPill({ status, waking, feed, now }: { status: ConnStatus; waking: boolean; feed: FeedState; now: number }) {
  let tone: "ok" | "warn" | "bad" = "ok";
  let text = feed.label;
  if (status !== "live") {
    tone = status === "connecting" || waking ? "warn" : "bad";
    text = waking ? "Waking backend…" : status === "connecting" ? "Connecting" : "Offline";
  } else if (feed.source === "none" && feed.freshness === "unavailable") {
    tone = "bad";
    text = "No source";
  } else if (feed.freshness === "stale" || (feed.marketOpen && (feed.stale || feed.pollFailing))) {
    tone = "bad";
    text = "Stale · Poll error";
  } else if (!feed.marketOpen) {
    tone = "warn";
    if (feed.session?.phase === "HOLIDAY" && feed.session.holidayName) {
      text = `${feed.session.holidayName} · Last session`;
    } else if (feed.session?.phase === "WEEKEND") {
      text = "Weekend · Last session";
    } else if (feed.session?.phase === "PRE_OPEN") {
      text = "Pre-open · Last session";
    } else {
      text = "NSE closed · Last session";
    }
  } else if (feed.delayed || feed.freshness === "delayed") {
    tone = "warn";
    text = feed.label || "Yahoo · Delayed";
  }
  const quoteTs = feed.lastQuoteAt || feed.updatedAt;
  return (
    <div className={`feed feed-${tone}`} title={feed.detail || text}>
      <span className="feed-dot" />
      <span className="feed-text">{text}</span>
      {status === "live" && quoteTs > 0 && (
        <span className="feed-age">
          {feed.marketOpen ? ago(now, quoteTs) : `${istTimestamp(quoteTs)} IST`}
        </span>
      )}
    </div>
  );
}

export function TopCommandBar({
  quotes,
  status,
  waking,
  feed,
  now,
  theme,
  onToggleTheme,
  onOpenPalette,
  onOpenLookup,
  onOpenPortfolio,
  holdingsCount,
}: {
  quotes: Record<string, Quote>;
  status: ConnStatus;
  waking: boolean;
  feed: FeedState;
  now: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
  onOpenLookup: () => void;
  onOpenPortfolio: () => void;
  holdingsCount: number;
}) {
  return (
    <header className="cmd-bar">
      <div className="cmd-tape" role="region" aria-label="Indian benchmark indices">
        {INDICES.map(({ key, label }) => {
          const q = quotes[key];
          const up = (q?.changePct ?? 0) >= 0;
          const freshness = classifyQuoteFreshness(q, feed, now);
          return (
            <div
              className="tape-item"
              key={key}
              title={
                q
                  ? `${label}: ${quoteSourceName(q.source, q.exchange)} · ${freshness.badge} · ${istTimestamp(q.ts)} IST`
                  : `${label}: Waiting for quote`
              }
            >
              <span className="tape-label">{label}</span>
              {q ? (
                <>
                  <span className="tape-val">{fmtINR(q.ltp)}</span>
                  <span className={`tape-pct ${up ? "txt-up" : "txt-down"}`}>
                    {up ? "+" : ""}
                    {q.changePct.toFixed(2)}%
                  </span>
                </>
              ) : (
                <span className="shimmer shimmer-sm" />
              )}
            </div>
          );
        })}
      </div>

      <div className="cmd-actions">
        <FeedPill status={status} waking={waking} feed={feed} now={now} />
        <button className="cmd-trigger" onClick={onOpenPalette} title="Open global command palette (⌘K or /)">
          <NavIcon name="search" size={14} />
          <span className="cmd-trigger-label">Search 500 stocks…</span>
          <kbd>⌘K</kbd>
        </button>
        <button className="btn-icon-text" onClick={onOpenLookup} title="Fetch any NSE symbol outside NIFTY 500">
          + NSE Symbol
        </button>
        <button className="btn-icon-only" onClick={onToggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} title="Toggle dark/light theme">
          <NavIcon name={theme === "dark" ? "sun" : "moon"} size={15} />
        </button>
        <button className="btn-mint-outline cmd-portfolio-btn" onClick={onOpenPortfolio}>
          <NavIcon name="portfolio" size={14} />
          <span>Risk Desk</span>
          {holdingsCount > 0 && <span className="badge">{holdingsCount}</span>}
        </button>
      </div>
    </header>
  );
}

const RAIL_ITEMS: { id: WorkspaceView; label: string; icon: NavIconName; short: string }[] = [
  { id: "overview", label: "Overview", icon: "overview", short: "Overview" },
  { id: "heatmap", label: "Sector Heatmap", icon: "heatmap", short: "Heatmap" },
  { id: "workbench", label: "Chart Workbench", icon: "workbench", short: "Charts" },
  { id: "screener", label: "Pro Screener", icon: "screener", short: "Screener" },
  { id: "research", label: "Backtest & Feed", icon: "research", short: "Evidence" },
  { id: "about", label: "About & Risk", icon: "about", short: "About" },
];

export function TerminalRail({
  view,
  setView,
  collapsed,
  setCollapsed,
  watchRows,
  selectedSymbol,
  onSelectStock,
}: {
  view: WorkspaceView;
  setView: (v: WorkspaceView) => void;
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  watchRows: Row[];
  selectedSymbol: string | null;
  onSelectStock: (symbol: string) => void;
}) {
  return (
    <>
      <aside className={`t-rail ${collapsed ? "t-rail-collapsed" : ""}`} aria-label="Terminal navigation">
        <div className="t-rail-top">
          <BrandLogo
            compact={collapsed}
            onClick={(e) => {
              e.preventDefault();
              setView("overview");
            }}
          />
          <button
            className="btn-icon-only t-rail-toggle"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar navigation" : "Collapse sidebar navigation"}
            title={collapsed ? "Expand rail" : "Collapse rail"}
          >
            <NavIcon name="collapse" size={15} />
          </button>
        </div>

        <nav className="t-rail-nav" aria-label="Primary workspace views">
          {RAIL_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                className={`t-nav-btn ${active ? "t-nav-active" : ""}`}
                onClick={() => setView(item.id)}
                title={item.label}
                aria-current={active ? "page" : undefined}
              >
                <NavIcon name={item.icon} size={16} />
                {!collapsed && <span className="t-nav-label">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="t-rail-watch">
            <div className="t-rail-watch-head">
              <span>WATCHLIST</span>
              <button className="link-muted" onClick={() => setView("screener")}>
                All ({watchRows.length})
              </button>
            </div>
            <div className="t-rail-watch-list">
              {watchRows.slice(0, 10).map((r) => {
                const up = r.pct >= 0;
                return (
                  <button
                    key={r.stock.symbol}
                    className={`t-watch-row ${selectedSymbol === r.stock.symbol ? "t-watch-active" : ""}`}
                    onClick={() => onSelectStock(r.stock.symbol)}
                  >
                    <span className="t-watch-sym">{tickerOf(r.stock.symbol)}</span>
                    <span className="t-watch-q">
                      <span>{r.quote ? `₹${fmtINR(r.price)}` : "—"}</span>
                      <span className={r.quote ? (up ? "txt-up" : "txt-down") : "muted"}>{r.quote ? fmtPct(r.pct) : "—"}</span>
                    </span>
                  </button>
                );
              })}
              {watchRows.length === 0 && <div className="muted small">Star stocks to pin here.</div>}
            </div>
          </div>
        )}
      </aside>

      {/* Mobile bottom navigation bar */}
      <nav className="mobile-dock" aria-label="Mobile navigation">
        {RAIL_ITEMS.slice(0, 5).map((item) => (
          <button
            key={item.id}
            className={`mobile-dock-btn ${view === item.id ? "mobile-dock-active" : ""}`}
            onClick={() => setView(item.id)}
          >
            <NavIcon name={item.icon} size={16} />
            <span>{item.short}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
