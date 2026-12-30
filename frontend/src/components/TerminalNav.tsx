import type React from "react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { INDICES } from "../data/universe";
import { useClock } from "../hooks/useClock";
import { apiGet } from "../hooks/useMarketSocket";
import { ago, dirClass, dirOf, fmtDirPct, istTimestamp } from "../lib/format";
import { classifyQuoteFreshness, formatEodBadge, quoteSourceName } from "../lib/freshness";
import { triggerHaptic } from "../lib/haptics";
import type { ConnStatus, DataHealthResponse, FeedState, Quote, ThemeMode, WorkspaceView } from "../types/market";
import { BrandLogo, NavIcon, type NavIconName } from "./BrandPrimitives";
import { HeaderClockPill, SessionMiniBar } from "./MarketChronograph";
import { AccountMenu } from "./AccountMenu";
import { LivePrice } from "./LivePrice";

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
    (feed.source === "fyers" || feed.source === "upstox" || feed.source === "nse" || feed.source === "yahoo");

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
    if (!feed.marketOpen) {
      tone = "ok";
      text = `Closed · ${formatEodBadge(feed.eodMeta).replace(/^End of day\s*·\s*/i, "EOD ")}`;
    } else {
      tone = "warn";
      text = "Showing EOD data";
    }
  } else if (status !== "live") {
    tone = status === "connecting" || waking ? "warn" : "bad";
    text = waking ? "Waking server…" : status === "connecting" ? "Connecting" : feed.marketOpen ? "Live feed unavailable" : "Market closed";
  } else if (feed.source === "none" && feed.freshness === "unavailable") {
    tone = feed.marketOpen ? "bad" : "warn";
    text = feed.marketOpen ? "Live feed unavailable" : "Market closed";
  } else if (feed.freshness === "stale" || (feed.marketOpen && (feed.stale || feed.pollFailing))) {
    tone = "bad";
    text = quoteTs > 0 ? `Stale · last update ${istTimestamp(quoteTs)} IST` : "Stale feed";
  } else if (!feed.marketOpen) {
    tone = "ok";
    text = `Closed · ${formatEodBadge(feed.eodMeta).replace(/^End of day\s*·\s*/i, "EOD ")}`;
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

const TOP_NAV_LINKS: { id: WorkspaceView; to: string; label: string }[] = [
  { id: "movers", to: "/top-movers", label: "Top Movers" },
  { id: "heatmap", to: "/heatmap", label: "Heatmap" },
  { id: "screener", to: "/screener", label: "Screener" },
  { id: "workbench", to: "/charts", label: "Charts" },
  ...(FEATURE_IPO ? [{ id: "ipo" as const, to: "/ipo", label: "IPO" }] : []),
];

const MARKETS_MEGA_ITEMS: { to: string; title: string; desc: string }[] = [
  { to: "/markets", title: "Overview", desc: "Session summary, benchmark indices, and market pulse." },
  { to: "/markets#indices", title: "Indices", desc: "Nifty 50, Sensex, Bank Nifty, Fin Nifty, Midcap, IT & VIX." },
  { to: "/markets#breadth", title: "Market breadth", desc: "Advancers, decliners, A/D ratio, and near-52W extremes." },
  { to: "/markets#commodities", title: "Commodities & FX", desc: "Gold, Silver, Crude Oil, Natural Gas, Copper, and USD/INR." },
  { to: "/markets#fno", title: "F&O open interest", desc: "End-of-day NIFTY and BANKNIFTY call/put OI and PCR." },
  { to: "/news", title: "Market news", desc: "Headlines from Google News for Indian equities and indices." },
];

const MOBILE_PRIMARY: { id: WorkspaceView; to: string; label: string; icon: NavIconName }[] = [
  { id: "overview", to: "/desk", label: "Desk", icon: "overview" },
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
  theme: _theme,
  onToggleTheme: _onToggleTheme,
  colorBlind,
  onToggleColorBlind,
  onOpenPalette,
  onOpenHelp,
  onOpenPortfolio,
  onOpenWatchlist,
  watchCount,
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
  onOpenWatchlist: () => void;
  watchCount: number;
  holdingsCount: number;
  lookupInput: string;
  setLookupInput: (val: string) => void;
  lookupBusy: boolean;
  lookupMsg: { tone: "ok" | "bad"; text: string } | null;
  onSubmitLookup: () => void;
}) {
  const [lookupOpen, setLookupOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [marketsOpen, setMarketsOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const marketsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen && !marketsOpen) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (moreOpen && moreRef.current && !moreRef.current.contains(target)) setMoreOpen(false);
      if (marketsOpen && marketsRef.current && !marketsRef.current.contains(target)) setMarketsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMoreOpen(false);
        setMarketsOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreOpen, marketsOpen]);
  const now = useClock();

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitLookup();
  };

  // Native 120fps scroll-aware mobile header on non-overview routes (direct DOM class toggle — zero React re-renders)
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    if (view === "overview") {
      el.classList.remove("is-scroll-hidden");
      return;
    }
    let lastY = window.scrollY || 0;
    let hidden = false;
    let ticking = false;
    const onScroll = () => {
      if (window.innerWidth > 767) {
        if (hidden) {
          hidden = false;
          el.classList.remove("is-scroll-hidden");
        }
        return;
      }
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const y = Math.max(0, window.scrollY || 0);
        const delta = y - lastY;
        if (y <= 20) {
          if (hidden) {
            hidden = false;
            el.classList.remove("is-scroll-hidden");
          }
        } else if (delta >= 4 && y > 64) {
          if (!hidden) {
            hidden = true;
            el.classList.add("is-scroll-hidden");
          }
        } else if (delta <= -4) {
          if (hidden) {
            hidden = false;
            el.classList.remove("is-scroll-hidden");
          }
        }
        lastY = y;
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      el.classList.remove("is-scroll-hidden");
    };
  }, [view]);

  return (
    <header ref={headerRef} className="t-header">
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
                    <LivePrice value={q.ltp} className="t-tape-val" />
                    <span className={`t-tape-pct num ${dirClass(d)}`}>{fmtDirPct(q.changePct)}</span>
                  </>
                ) : (
                  <span className="t-tape-val num muted">—</span>
                )}
              </button>
            );
          })}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flex: "none" }}>
          <HeaderClockPill />
          <TerminalFeedPill status={status} waking={waking} feed={feed} />
        </div>
      </div>

      {/* Row 2: Command Bar */}
      <div className="t-cmd-row">
        <div className="t-cmd-left">
          <div className="t-top-brand">
            <BrandLogo />
          </div>
          <nav className="t-top-links" aria-label="Primary sections">
            <div ref={marketsRef} className="t-more-anchor">
              <button
                type="button"
                className={`t-top-link ${view === "markets" ? "t-top-link-on" : ""}`}
                aria-expanded={marketsOpen}
                aria-haspopup="menu"
                onClick={() => setMarketsOpen((v) => !v)}
              >
                Markets ▾
              </button>
              {marketsOpen && (
                <div className="t-mega-menu" role="menu" aria-label="Markets sections">
                  {MARKETS_MEGA_ITEMS.map((m) => (
                    <Link key={m.to} to={m.to} role="menuitem" className="t-mega-item" onClick={() => setMarketsOpen(false)}>
                      <strong>{m.title}</strong>
                      <span>{m.desc}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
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
                More ▾
              </button>
              {moreOpen && (
                <div className="t-more-menu" role="menu" aria-label="More sections">
                  <Link to="/desk" role="menuitem" onClick={() => setMoreOpen(false)}>
                    Overview
                  </Link>
                  <Link to="/research" role="menuitem" onClick={() => setMoreOpen(false)}>
                    Signal Evidence
                  </Link>
                  <Link to="/about#methodology" role="menuitem" onClick={() => setMoreOpen(false)}>
                    Methodology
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
                  <a href="/pro/" role="menuitem" onClick={() => setMoreOpen(false)}>
                    Founding Access (Free)
                  </a>
                </div>
              )}
            </div>
            <a href="/pro/" className="ce-nav-founding" title="Claim free Founding Member Access">
              <span className="ce-founding-dot" aria-hidden="true" />
              Founding Access
            </a>
          </nav>

          <button
            type="button"
            className="t-search-trigger"
            onClick={onOpenPalette}
            aria-keyshortcuts="/ Control+K Meta+K"
            title="Search any NIFTY 500 stock or jump to workspace (/ or ⌘K)"
          >
            <NavIcon name="search" size={14} />
            <span>Search 500 stocks…</span>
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
            className="btn btn-ghost t-ctrl-btn"
            onClick={onOpenWatchlist}
            title="Open saved watchlist"
          >
            <span>Watchlist</span>
            {watchCount > 0 && <span className="badge">{watchCount}</span>}
          </button>
          <button
            type="button"
            className={`btn btn-ghost t-ctrl-btn ${colorBlind ? "btn-cb-on" : ""}`}
            onClick={onToggleColorBlind}
            aria-pressed={colorBlind}
            title="Colour-blind safe palette (blue/orange)"
          >
            {colorBlind ? "Colour-blind: On" : "Colour-blind"}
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
          <AccountMenu holdingsCount={holdingsCount} onOpenPortfolio={onOpenPortfolio} />
        </div>
      </div>

      {/* Persistent compact session strip on every page except /desk */}
      {view !== "overview" && <SessionMiniBar />}
    </header>
  );
}

export function MobileBottomBar({
  view,
  onOpenWatchlist,
}: {
  view: WorkspaceView;
  onOpenWatchlist: () => void;
}) {
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const moreWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mobileMoreOpen) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      if (moreWrapRef.current && !moreWrapRef.current.contains(e.target as Node)) {
        setMobileMoreOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMoreOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("touchstart", onOutside, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("touchstart", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [mobileMoreOpen]);

  return (
    <nav className="t-mobile-dock t-mobile-dock-pro" aria-label="Mobile navigation">
      {MOBILE_PRIMARY.map((item) => {
        const active = view === item.id;
        return (
          <Link
            key={item.id}
            to={item.to}
            className={`t-mobile-dock-btn ${active ? "t-mobile-dock-on" : ""}`}
            aria-current={active ? "page" : undefined}
            onClick={() => { triggerHaptic("select"); setMobileMoreOpen(false); }}
          >
            <NavIcon name={item.icon} size={17} />
            <span>{item.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        className="t-mobile-dock-btn"
        aria-label="Open Watchlist"
        onClick={() => { triggerHaptic("select"); setMobileMoreOpen(false); onOpenWatchlist(); }}
      >
        <svg viewBox="0 0 24 24" width={17} height={17} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3.5l2.6 5.26 5.8.84-4.2 4.1 1 5.77L12 16.75l-5.2 2.72 1-5.77-4.2-4.1 5.8-.84L12 3.5z" />
        </svg>
        <span>Watchlist</span>
      </button>
      <Link
        to="/portfolio"
        className={`t-mobile-dock-btn ${view === "portfolio" ? "t-mobile-dock-on" : ""}`}
        aria-current={view === "portfolio" ? "page" : undefined}
        onClick={() => { triggerHaptic("select"); setMobileMoreOpen(false); }}
      >
        <NavIcon name="portfolio" size={17} />
        <span>Portfolio</span>
      </Link>
      <div className="t-mobile-more-wrap" ref={moreWrapRef}>
        <button
          type="button"
          className={`t-mobile-dock-btn ${mobileMoreOpen || view === "markets" || view === "heatmap" || view === "movers" || view === "workbench" || view === "research" || view === "about" || view === "ipo" ? "t-mobile-dock-on" : ""}`}
          aria-expanded={mobileMoreOpen}
          aria-haspopup="menu"
          onClick={() => { triggerHaptic("select"); setMobileMoreOpen((v) => !v); }}
        >
          <NavIcon name="more" size={17} />
          <span>More</span>
        </button>
        {mobileMoreOpen && (
          <div className="t-mobile-more-sheet" role="menu" aria-label="More workspaces">
            <Link to="/markets" role="menuitem" onClick={() => setMobileMoreOpen(false)}>
              Markets
            </Link>
            <Link to="/heatmap" role="menuitem" onClick={() => setMobileMoreOpen(false)}>
              Heatmap
            </Link>
            <Link to="/top-movers" role="menuitem" onClick={() => setMobileMoreOpen(false)}>
              Top Movers
            </Link>
            <Link to="/charts" role="menuitem" onClick={() => setMobileMoreOpen(false)}>
              Charts
            </Link>
            <Link to="/research" role="menuitem" onClick={() => setMobileMoreOpen(false)}>
              Signal Evidence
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
            <a href="/pro/" role="menuitem" onClick={() => { triggerHaptic("light"); setMobileMoreOpen(false); }}>
              Founding Access (Free)
            </a>
          </div>
        )}
      </div>
    </nav>
  );
}
