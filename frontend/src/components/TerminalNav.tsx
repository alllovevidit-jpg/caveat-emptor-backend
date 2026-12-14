import type React from "react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { INDICES } from "../data/universe";
import { useClock } from "../hooks/useClock";
import { apiGet } from "../hooks/useMarketSocket";
import { ago, dirClass, dirOf, fmtDirPct, fmtINR, istTimestamp, tickerOf } from "../lib/format";
import { classifyQuoteFreshness, formatEodBadge, quoteSourceName } from "../lib/freshness";
import type { ConnStatus, DataHealthResponse, FeedState, Quote, Row, ThemeMode, WorkspaceView } from "../types/market";
import { BrandLogo, NavIcon, type NavIconName } from "./BrandPrimitives";

export function TerminalFeedPill({
  status,
  waking,
  feed,
}: {
  status: ConnStatus;
  waking: boolean;
  feed: FeedState;
}) {
  const now = useClock();
  const [open, setOpen] = useState(false);
  const [health, setHealth] = useState<DataHealthResponse | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      if (!alive) return;
      setLoadingHealth(true);
      apiGet<DataHealthResponse>("/api/v1/health/data")
        .then((res) => {
          if (alive) setHealth(res);
        })
        .catch(() => {
          if (alive) setHealth(null);
        })
        .finally(() => {
          if (alive) setLoadingHealth(false);
        });
    }, 0);
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const quoteTs = feed.lastQuoteAt || feed.updatedAt;
  const hasEod = Boolean(feed.eodMeta?.asOf) || feed.source === "nse_eod";
  const liveHealthy =
    status === "live" &&
    !feed.pollFailing &&
    !feed.stale &&
    (feed.source === "fyers" || feed.source === "nse" || feed.source === "yahoo");

  let tone: "ok" | "warn" | "bad" = "ok";
  let text = feed.label;

  if (liveHealthy && feed.marketOpen) {
    if (feed.delayed || feed.freshness === "delayed" || feed.source === "yahoo") {
      tone = "warn";
      text = "Yahoo · delayed";
    } else {
      tone = "ok";
      text = "Live";
    }
  } else if (hasEod) {
    tone = "warn";
    if (!feed.marketOpen && status === "live") {
      text = formatEodBadge(feed.eodMeta);
    } else {
      text = "Live feed unavailable. Showing end-of-day data.";
    }
  } else if (status !== "live") {
    tone = status === "connecting" || waking ? "warn" : "bad";
    text = waking ? "Waking server…" : status === "connecting" ? "Connecting" : "Live feed unavailable";
  } else if (feed.source === "none" && feed.freshness === "unavailable") {
    tone = "bad";
    text = "Live feed unavailable";
  } else if (feed.freshness === "stale" || (feed.marketOpen && (feed.stale || feed.pollFailing))) {
    tone = "bad";
    text = quoteTs > 0 ? `Stale · last update ${istTimestamp(quoteTs)} IST` : "Stale feed";
  } else if (!feed.marketOpen) {
    tone = "warn";
    text = formatEodBadge(feed.eodMeta);
  }

  return (
    <div ref={wrapRef} className="feed-anchor">
      <button
        type="button"
        className={`feed feed-${tone} feed-btn`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Inspect data source status"
      >
        <span className="feed-dot" />
        <span className="feed-text">{text}</span>
        {hasEod && feed.eodMeta?.asOf && text.startsWith("Live feed unavailable") && (
          <span className="feed-age num">{formatEodBadge(feed.eodMeta)}</span>
        )}
        {liveHealthy && quoteTs > 0 && (
          <span className="feed-age num">
            {feed.marketOpen ? ago(now, quoteTs) : `${istTimestamp(quoteTs)} IST`}
          </span>
        )}
      </button>

      {open && (
        <div className="data-status-popover" role="dialog" aria-label="Data status">
          <div className="data-status-head">
            <strong>Data status</strong>
            <span className="muted small">{feed.marketOpen ? "Market open" : "Market closed"}</span>
          </div>
          {loadingHealth ? (
            <p className="muted small" aria-busy="true">Checking providers…</p>
          ) : health?.providers ? (
            <ul className="data-status-list">
              {Object.entries(health.providers).map(([name, info]) => (
                <li key={name}>
                  <span className="data-status-name">{name.toUpperCase()}</span>
                  <span className={`data-status-state state-${info.state}`}>{info.state}</span>
                  <span className="muted small num">{info.symbols_covered} syms</span>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="data-status-list">
              <li>
                <span className="data-status-name">STATIC EOD</span>
                <span className={`data-status-state state-${hasEod ? "ok" : "degraded"}`}>
                  {hasEod ? "ok" : "degraded"}
                </span>
                <span className="muted small num">{hasEod ? formatEodBadge(feed.eodMeta) : "unavailable"}</span>
              </li>
              <li>
                <span className="data-status-name">LIVE FEED</span>
                <span className="data-status-state state-blocked">{status === "live" ? "degraded" : "offline"}</span>
                <span className="muted small">Backend unreachable</span>
              </li>
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export const FEATURE_IPO =
  ((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_FEATURE_IPO ?? "") === "true";

interface NavGroup {
  heading: string;
  items: { id: WorkspaceView; to: string; label: string; short: string; icon: NavIconName }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: "MARKET",
    items: [
      { id: "overview", to: "/", label: "Overview", short: "Home", icon: "overview" },
      { id: "markets", to: "/markets", label: "Markets", short: "Markets", icon: "markets" },
      { id: "heatmap", to: "/heatmap", label: "Sector Heatmap", short: "Heatmap", icon: "heatmap" },
    ],
  },
  {
    heading: "DISCOVER",
    items: [
      { id: "screener", to: "/screener", label: "Stock Screener", short: "Screener", icon: "screener" },
      { id: "workbench", to: "/charts", label: "Stock Charts", short: "Charts", icon: "workbench" },
      ...(FEATURE_IPO ? [{ id: "ipo" as const, to: "/ipo", label: "IPO Centre", short: "IPO", icon: "research" as const }] : []),
    ],
  },
  {
    heading: "ANALYSE",
    items: [
      { id: "research", to: "/research", label: "Backtest & Signals", short: "Backtest", icon: "research" },
      { id: "portfolio", to: "/portfolio", label: "Paper Portfolio", short: "Portfolio", icon: "portfolio" },
    ],
  },
  {
    heading: "SYSTEM",
    items: [{ id: "about", to: "/about", label: "Data Health & About", short: "System", icon: "about" }],
  },
];

const TOP_NAV_LINKS: { id: WorkspaceView; to: string; label: string }[] = [
  { id: "markets", to: "/markets", label: "Markets" },
  { id: "heatmap", to: "/heatmap", label: "Heatmap" },
  { id: "screener", to: "/screener", label: "Screener" },
  { id: "workbench", to: "/charts", label: "Charts" },
  { id: "portfolio", to: "/portfolio", label: "Portfolio" },
  ...(FEATURE_IPO ? [{ id: "ipo" as const, to: "/ipo", label: "IPO" }] : []),
];

const MOBILE_PRIMARY: { id: WorkspaceView; to: string; label: string; icon: NavIconName }[] = [
  { id: "overview", to: "/", label: "Home", icon: "overview" },
  { id: "markets", to: "/markets", label: "Markets", icon: "markets" },
  { id: "heatmap", to: "/heatmap", label: "Heatmap", icon: "heatmap" },
  { id: "screener", to: "/screener", label: "Screener", icon: "screener" },
];

export function TopCommandBar({
  quotes,
  status,
  waking,
  feed,
  selectedIndexKey,
  onSelectIndex,
  view,
  onNavigate,
  theme,
  onToggleTheme,
  colorBlind,
  onToggleColorBlind,
  onOpenPalette,
  onOpenHelp,
  onOpenPortfolio,
  holdingsCount,
  lookupInput,
  setLookupInput,
  lookupBusy,
  lookupMsg,
  onSubmitLookup,
}: {
  quotes: Record<string, Quote>;
  status: ConnStatus;
  waking: boolean;
  feed: FeedState;
  selectedIndexKey: string;
  onSelectIndex: (key: string) => void;
  view: WorkspaceView;
  onNavigate: (v: WorkspaceView) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  colorBlind: boolean;
  onToggleColorBlind: () => void;
  onOpenPalette: () => void;
  onOpenHelp: () => void;
  onOpenPortfolio: () => void;
  holdingsCount: number;
  lookupInput: string;
  setLookupInput: (val: string) => void;
  lookupBusy: boolean;
  lookupMsg: { tone: "ok" | "bad"; text: string } | null;
  onSubmitLookup: () => void;
}) {
  const [lookupOpen, setLookupOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);
  const now = useClock();

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitLookup();
  };

  return (
    <header className="t-header">
      {/* Row 1: Compact clickable index tape + connection pill */}
      <div className="t-tape-row" role="region" aria-label="Indian market indices">
        <div className="t-tape-scroll">
          {INDICES.map(({ key, label }) => {
            const q = quotes[key];
            const d = dirOf(q?.changePct ?? 0);
            const active = selectedIndexKey === key && view === "overview";
            const freshness = classifyQuoteFreshness(q, feed, now);
            return (
              <button
                key={key}
                type="button"
                className={`t-tape-btn ${active ? "t-tape-btn-on" : ""}`}
                onClick={() => {
                  onSelectIndex(key);
                  if (view !== "overview") onNavigate("overview");
                }}
                title={
                  q
                    ? `${label}: ${quoteSourceName(q.source, q.exchange)} · ${freshness.badge} · ${istTimestamp(q.ts)} IST`
                    : `${label}: Waiting for quote`
                }
              >
                <span className="t-tape-lbl">{label}</span>
                {q ? (
                  <>
                    <span className="t-tape-val num">{fmtINR(q.ltp)}</span>
                    <span className={`t-tape-pct num ${dirClass(d)}`}>{fmtDirPct(q.changePct)}</span>
                  </>
                ) : (
                  <span className="shimmer shimmer-sm" />
                )}
              </button>
            );
          })}
        </div>
        <TerminalFeedPill status={status} waking={waking} feed={feed} />
      </div>

      {/* Row 2: Command Bar */}
      <div className="t-cmd-row">
        <div className="t-cmd-left">
          <div className="t-mobile-brand">
            <BrandLogo
              compact
              onClick={(e) => {
                e.preventDefault();
                onNavigate("overview");
              }}
            />
          </div>
          <nav className="t-top-links" aria-label="Primary sections">
            {TOP_NAV_LINKS.map((item) => {
              const active = view === item.id;
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  className={`t-top-link ${active ? "t-top-link-on" : ""}`}
                  aria-current={active ? "page" : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
            <div ref={moreRef} className="t-more-anchor">
              <button
                type="button"
                className={`t-top-link ${view === "overview" || view === "research" || view === "about" ? "t-top-link-on" : ""}`}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                onClick={() => setMoreOpen((v) => !v)}
              >
                More
              </button>
              {moreOpen && (
                <div className="t-more-menu" role="menu" aria-label="More sections">
                  <Link to="/" role="menuitem" onClick={() => setMoreOpen(false)}>
                    Overview
                  </Link>
                  <Link to="/research" role="menuitem" onClick={() => setMoreOpen(false)}>
                    Backtest &amp; Signals
                  </Link>
                  <Link to="/about" role="menuitem" onClick={() => setMoreOpen(false)}>
                    About &amp; Data Health
                  </Link>
                  <Link to="/team" role="menuitem" onClick={() => setMoreOpen(false)}>
                    Team
                  </Link>
                  <Link to="/privacy" role="menuitem" onClick={() => setMoreOpen(false)}>
                    Privacy &amp; Terms
                  </Link>
                </div>
              )}
            </div>
          </nav>

          <button
            type="button"
            className="t-search-trigger"
            onClick={onOpenPalette}
            aria-keyshortcuts="/ Control+K Meta+K"
            title="Search any NIFTY 500 stock or jump to workspace (/ or ⌘K)"
          >
            <NavIcon name="search" size={14} />
            <span>Search 500 stocks. Press / to focus.</span>
            <kbd>/</kbd>
          </button>

          <div className="t-lookup-anchor">
            <button
              type="button"
              className={`btn btn-ghost t-ctrl-btn ${lookupOpen ? "t-ctrl-on" : ""}`}
              onClick={() => setLookupOpen((v) => !v)}
              aria-expanded={lookupOpen}
              title="Fetch any listed NSE symbol outside NIFTY 500"
            >
              + NSE Symbol
            </button>
            {lookupOpen && (
              <form className="t-lookup-popover" onSubmit={handleLookupSubmit}>
                <label className="sr-only" htmlFor="t-nse-lookup-input">
                  NSE ticker symbol
                </label>
                <input
                  id="t-nse-lookup-input"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="e.g. ZOMATO, SUZLON"
                  disabled={lookupBusy}
                  autoFocus
                />
                <button type="submit" className="btn btn-primary" disabled={lookupBusy || !lookupInput.trim()}>
                  {lookupBusy ? "Fetching…" : "Fetch"}
                </button>
                {lookupMsg && (
                  <span className={`t-lookup-msg ${lookupMsg.tone === "ok" ? "txt-up" : "txt-down"}`}>{lookupMsg.text}</span>
                )}
              </form>
            )}
          </div>
        </div>

        <div className="t-cmd-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-pressed={theme === "light"}
            aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
            title={theme === "light" ? "Dark terminal theme" : "Light terminal theme"}
          >
            <NavIcon name={theme === "light" ? "moon" : "sun"} size={15} />
          </button>
          <button
            type="button"
            className={`btn btn-ghost t-ctrl-btn ${colorBlind ? "btn-cb-on" : ""}`}
            onClick={onToggleColorBlind}
            aria-pressed={colorBlind}
            title="Colour-blind safe palette (blue/orange)"
          >
            {colorBlind ? "CB On" : "CB Palette"}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenHelp}
            aria-label="Keyboard shortcuts"
            aria-keyshortcuts="?"
            title="Keyboard shortcuts (?)"
          >
            ?
          </button>
          <button type="button" className="btn btn-accent t-portfolio-cta" onClick={onOpenPortfolio}>
            <NavIcon name="portfolio" size={14} />
            <span>Portfolio</span>
            {holdingsCount > 0 && <span className="badge">{holdingsCount}</span>}
          </button>
        </div>
      </div>
    </header>
  );
}

export function TerminalSidebar({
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
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  return (
    <>
      <aside className={`t-sidebar ${collapsed ? "t-sidebar-collapsed" : ""}`} aria-label="Workspace navigation">
        <div className="t-sidebar-brand">
          <BrandLogo
            compact={collapsed}
            onClick={(e) => {
              e.preventDefault();
              setView("overview");
            }}
          />
          <button
            type="button"
            className="icon-btn t-collapse-btn"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <NavIcon name="collapse" size={15} />
          </button>
        </div>

        <nav className="t-sidebar-nav" aria-label="Primary workspace sections">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading} className="t-nav-group">
              {!collapsed && <div className="t-nav-heading">{group.heading}</div>}
              {group.items.map((item) => {
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`t-nav-item ${active ? "t-nav-item-active" : ""}`}
                    onClick={() => setView(item.id)}
                    aria-current={active ? "page" : undefined}
                    title={item.label}
                  >
                    <NavIcon name={item.icon} size={16} />
                    {!collapsed && <span>{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {!collapsed && (
          <div className="t-sidebar-watch">
            <div className="t-watch-head">
              <span>WATCHLIST ({watchRows.length})</span>
              <button type="button" className="link small" onClick={() => setView("screener")}>
                Manage
              </button>
            </div>
            <div className="t-watch-list">
              {watchRows.slice(0, 10).map((r) => {
                const d = dirOf(r.pct);
                return (
                  <button
                    key={r.stock.symbol}
                    type="button"
                    className={`t-watch-item ${selectedSymbol === r.stock.symbol ? "t-watch-item-on" : ""}`}
                    onClick={() => onSelectStock(r.stock.symbol)}
                  >
                    <span className="t-watch-sym">{tickerOf(r.stock.symbol)}</span>
                    <span className="t-watch-nums num">
                      <span>{r.quote ? fmtINR(r.price) : "—"}</span>
                      <span className={r.quote ? dirClass(d) : "muted"}>{r.quote ? fmtDirPct(r.pct) : "—"}</span>
                    </span>
                  </button>
                );
              })}
              {watchRows.length === 0 && (
                <p className="muted small" style={{ margin: "6px 4px" }}>
                  Star stocks in Screener to pin live quotes here.
                </p>
              )}
            </div>
          </div>
        )}
      </aside>

      <nav className="t-mobile-dock" aria-label="Mobile workspace navigation">
        {MOBILE_PRIMARY.map((item) => {
          const active = view === item.id;
          return (
            <Link
              key={item.id}
              to={item.to}
              className={`t-mobile-dock-btn ${active ? "t-mobile-dock-on" : ""}`}
              aria-current={active ? "page" : undefined}
              onClick={() => setMobileMoreOpen(false)}
            >
              <NavIcon name={item.icon} size={16} />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <div className="t-mobile-more-wrap">
          <button
            type="button"
            className={`t-mobile-dock-btn ${mobileMoreOpen || view === "workbench" || view === "portfolio" || view === "research" || view === "about" || view === "ipo" ? "t-mobile-dock-on" : ""}`}
            aria-expanded={mobileMoreOpen}
            aria-haspopup="menu"
            onClick={() => setMobileMoreOpen((v) => !v)}
          >
            <NavIcon name="more" size={16} />
            <span>More</span>
          </button>
          {mobileMoreOpen && (
            <div className="t-mobile-more-sheet" role="menu" aria-label="More workspaces">
              <Link to="/charts" role="menuitem" onClick={() => setMobileMoreOpen(false)}>
                Charts
              </Link>
              <Link to="/portfolio" role="menuitem" onClick={() => setMobileMoreOpen(false)}>
                Portfolio
              </Link>
              <Link to="/research" role="menuitem" onClick={() => setMobileMoreOpen(false)}>
                Backtest &amp; Signals
              </Link>
              {FEATURE_IPO && (
                <Link to="/ipo" role="menuitem" onClick={() => setMobileMoreOpen(false)}>
                  IPO Centre
                </Link>
              )}
              <Link to="/about" role="menuitem" onClick={() => setMobileMoreOpen(false)}>
                About &amp; Data Health
              </Link>
              <Link to="/team" role="menuitem" onClick={() => setMobileMoreOpen(false)}>
                Team
              </Link>
              <Link to="/privacy" role="menuitem" onClick={() => setMobileMoreOpen(false)}>
                Privacy
              </Link>
            </div>
          )}
        </div>
      </nav>
    </>
  );
}
