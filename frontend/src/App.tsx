import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { DisclaimerFooter, type NavTarget } from "./components/AboutSection";
import { AlertBanner } from "./components/AlertBanner";
import { BrandLogo } from "./components/BrandPrimitives";
import { CommandPalette } from "./components/CommandPalette";
import { FriendshipNoteModal } from "./components/FriendshipNoteModal";
import { MoverList, SectorBars } from "./components/InsightsSection";
import { KeyboardHelpDialog } from "./components/KeyboardHelpDialog";
import { PanelErrorBoundary } from "./components/PanelErrorBoundary";
import { StockTable, Tile } from "./components/StockCards";
import { StockDrawer } from "./components/StockDrawer";
import { FEATURE_IPO, MobileBottomBar, TopCommandBar } from "./components/TerminalNav";
import { WatchlistDrawer } from "./components/WatchlistDrawer";
import {
  PAPER_AUTH_EVENT,
  getActivePaperUser,
  loadVaultPortfolioSnapshot,
  saveVaultPortfolioSnapshot,
} from "./lib/paperAuth";
import { useGridColumns } from "./hooks/useGridColumns";
import { WindowedSectorGrid } from "./components/WindowedScreener";

import { OverviewWorkspace } from "./components/OverviewWorkspace";
const PortfolioModal = lazy(() => import("./components/PortfolioModal").then((m) => ({ default: m.PortfolioModal })));
const TopMoversPage = lazy(() => import("./components/TopMoversPage").then((m) => ({ default: m.TopMoversPage })));
const NewsPage = lazy(() => import("./components/NewsPage").then((m) => ({ default: m.NewsPage })));
const MarketsPage = lazy(() => import("./components/MarketsPage").then((m) => ({ default: m.MarketsPage })));
const StockHeatmap = lazy(() => import("./components/StockHeatmap").then((m) => ({ default: m.StockHeatmap })));
const ScreenerBoards = lazy(() => import("./components/ScreenerBoards").then((m) => ({ default: m.ScreenerBoards })));
const WorkbenchView = lazy(() => import("./components/WorkbenchView").then((m) => ({ default: m.WorkbenchView })));
const SystemHealthView = lazy(() => import("./components/SystemHealthView").then((m) => ({ default: m.SystemHealthView })));
const TrackRecordPanel = lazy(() => import("./components/TrackRecordPanel").then((m) => ({ default: m.TrackRecordPanel })));
const IpoCentre = lazy(() => import("./components/IpoCentre").then((m) => ({ default: m.IpoCentre })));

// Prefetch core navigation chunks during browser idle time so switching tabs is instant.
let routeChunksPrefetched = false;
function prefetchRouteChunks() {
  if (routeChunksPrefetched || typeof window === "undefined") return;
  routeChunksPrefetched = true;
  const loadAll = () => {
    void import("./components/MarketsPage");
    void import("./components/TopMoversPage");
    void import("./components/StockHeatmap");
    void import("./components/ScreenerBoards");
    void import("./components/SystemHealthView");
    void import("./components/WorkbenchView");
    void import("./components/NewsPage");
  };
  const win = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
  if (typeof win.requestIdleCallback === "function") {
    win.requestIdleCallback(loadAll, { timeout: 1200 });
  } else {
    window.setTimeout(loadAll, 300);
  }
}
import { GROUP_ORDER, groupOf, INDICES, ULTIMATE_INDIAN_MARKET_UNIVERSE } from "./data/universe";
import { lookupSymbol, useBacktest, useMarketSocket } from "./hooks/useMarketSocket";
import { usePersistentState } from "./hooks/useMotion";
import { dirClass, dirOf, fmtCurrency, fmtDirPct, fmtNum, fmtPct, istDate, tickerOf } from "./lib/format";
import { parseScreenerBoard, type ScreenerBoard } from "./lib/screenerBoards";
import { runViewTransition } from "./lib/viewTransition";
import {
  average,
  computeSignal,
  DEFAULT_RISK_BUDGET,
  downloadBackup,
  evidenceOf,
  isBuy,
  isSell,
  parseBackup,
  portfolioFromHistory,
  summarizePortfolio,
} from "./lib/quant";
import type {
  Analytics,
  CustomStock,
  Group,
  HistoryPoint,
  Holding,
  JournalEntry,
  Quote,
  Row,
  Signal,
  SignalFilter,
  SortKey,
  Stock,
  ThemeMode,
  ViewMode,
  WorkspaceView,
} from "./types/market";

const LS_HOLDINGS = "marketmind.portfolio.v2";
const LS_HISTORY = "marketmind.portfolio.history.v2";
const LS_WATCH = "marketmind.watchlist.v2";
const STARTER_WATCH = ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS", "ICICIBANK.NS", "SBIN.NS"];
const LS_VIEW = "marketmind.view.v2";
const LS_CUSTOM = "marketmind.custom.v1";
const LS_RISK = "marketmind.riskbudget.v1";
const LS_JOURNAL = "marketmind.journal.v1";
const LS_COLOR_BLIND = "marketmind.colorblind.v1";
const LS_THEME = "marketmind.theme.v1";

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { err: Error | null }> {
  state: { err: Error | null } = { err: null };

  static getDerivedStateFromError(err: Error) {
    return { err };
  }

  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="fallback">
        <BrandLogo />
        <h1>Something went wrong in the interface</h1>
        <p className="muted">Try reloading the page. Your saved holdings and watchlist are kept locally in this browser.</p>
        <pre>{this.state.err.message}</pre>
        <button className="btn btn-accent" onClick={() => location.reload()}>
          Reload page
        </button>
      </div>
    );
  }
}

// Reuse the same Row object while a stock's own data is unchanged so memoized tiles skip re-rendering on unrelated ticks.
const ROW_CACHE = new Map<string, { stock: Stock; quote: Quote | undefined; ana: Analytics | undefined; row: Row }>();
function rowFor(stock: Stock, quote: Quote | undefined, ana: Analytics | undefined): Row {
  const hit = ROW_CACHE.get(stock.symbol);
  if (hit && hit.stock === stock && hit.quote === quote && hit.ana === ana) return hit.row;
  const row: Row = {
    stock,
    quote,
    price: quote?.ltp ?? 0,
    pct: quote?.changePct ?? 0,
    signal: computeSignal(quote, ana),
  };
  ROW_CACHE.set(stock.symbol, { stock, quote, ana, row });
  return row;
}

function normalizeRouteSymbol(raw: string): string {
  const s = raw.trim().toUpperCase();
  if (!s) return "RELIANCE.NS";
  return s.endsWith(".NS") || s.endsWith(".BO") ? s : `${s}.NS`;
}

function routePathFor(next: WorkspaceView, anchor?: string, sym?: string): string {
  if (next === "overview") return anchor ? `/desk#${anchor}` : "/desk";
  if (next === "markets") return anchor ? `/markets#${anchor}` : "/markets";
  if (next === "movers") return "/top-movers";
  if (next === "heatmap") return anchor ? `/heatmap#${anchor}` : "/heatmap";
  if (next === "screener") return anchor ? `/screener#${anchor}` : "/screener";
  if (next === "workbench") return `/charts/${encodeURIComponent(tickerOf(sym || "RELIANCE.NS"))}`;
  if (next === "portfolio") return "/portfolio";
  if (next === "research") return anchor ? `/research#${anchor}` : "/research";
  if (next === "ipo") return "/ipo";
  if (next === "news") return "/news";
  if (next === "health") return "/data-health";
  if (next === "about") {
    if (anchor === "team") return "/team";
    if (anchor === "privacy") return "/privacy";
    return anchor && anchor !== "about" ? `/about#${anchor}` : "/about";
  }
  return "/desk";
}

function routeStateFromLocation(pathname: string, search: string, hash: string): {
  workspace: WorkspaceView;
  sym: string | null;
  anchor: string;
  heatmapIndex?: string | null;
  heatmapSector?: string | null;
  screenerBoard?: ScreenerBoard;
} {
  const params = new URLSearchParams(search);
  const qSym = params.get("symbol")?.trim();
  if (qSym) return { workspace: "workbench", sym: normalizeRouteSymbol(qSym), anchor: "" };

  const clean = pathname.replace(/\/+$/, "").toLowerCase() || "/";
  const h = hash.replace(/^#/, "").toLowerCase();

  if (clean === "/desk") return { workspace: "overview", sym: null, anchor: h };
  if (clean === "/markets") return { workspace: "markets", sym: null, anchor: h };
  if (clean === "/top-movers") return { workspace: "movers", sym: null, anchor: h };
  if (clean === "/heatmap") {
    return { workspace: "heatmap", sym: null, anchor: h, heatmapIndex: null, heatmapSector: null };
  }
  if (clean.startsWith("/heatmap/sector/")) {
    const seg = decodeURIComponent(clean.slice("/heatmap/sector/".length).split("/")[0] || "");
    return { workspace: "heatmap", sym: null, anchor: h, heatmapIndex: null, heatmapSector: seg || null };
  }
  if (clean.startsWith("/heatmap/")) {
    const seg = decodeURIComponent(clean.slice("/heatmap/".length).split("/")[0] || "");
    return { workspace: "heatmap", sym: null, anchor: h, heatmapIndex: seg || null, heatmapSector: null };
  }
  if (clean === "/screener") {
    return { workspace: "screener", sym: null, anchor: h, screenerBoard: "all" };
  }
  if (clean.startsWith("/screener/")) {
    const seg = decodeURIComponent(clean.slice("/screener/".length).split("/")[0] || "");
    return { workspace: "screener", sym: null, anchor: h, screenerBoard: parseScreenerBoard(seg) };
  }
  if (clean === "/charts") return { workspace: "workbench", sym: null, anchor: h };
  if (clean.startsWith("/charts/")) {
    const seg = decodeURIComponent(clean.slice("/charts/".length).split("/")[0] || "");
    return { workspace: "workbench", sym: seg ? normalizeRouteSymbol(seg) : null, anchor: h };
  }
  if (clean === "/portfolio") return { workspace: "portfolio", sym: null, anchor: h };
  if (clean === "/research" || clean === "/evidence") return { workspace: "research", sym: null, anchor: h };
  if (clean === "/ipo" && FEATURE_IPO) return { workspace: "ipo", sym: null, anchor: h };
  if (clean === "/news") return { workspace: "news", sym: null, anchor: h };
  if (clean === "/data-health") return { workspace: "health", sym: null, anchor: h };
  if (clean === "/team") return { workspace: "about", sym: null, anchor: h || "team" };
  if (clean === "/privacy") return { workspace: "about", sym: null, anchor: h || "privacy" };
  if (clean === "/about") return { workspace: "about", sym: null, anchor: h };

  if (h === "market-board" || h === "screener") return { workspace: "screener", sym: null, anchor: h };
  if (h === "heatmap") return { workspace: "heatmap", sym: null, anchor: h };
  if (h === "workbench") return { workspace: "workbench", sym: null, anchor: "" };
  if (h === "signal-track-record" || h === "research" || h === "market-insights" || h === "data-methodology") {
    return { workspace: "research", sym: null, anchor: h };
  }
  if (h === "portfolio") return { workspace: "portfolio", sym: null, anchor: h };
  if (h === "about" || h === "team" || h === "privacy" || h === "terms") return { workspace: "about", sym: null, anchor: h };
  return { workspace: "overview", sym: null, anchor: h };
}

function CaveatEmptorApp() {
  const location = useLocation();
  const navigate = useNavigate();
  const [custom, setCustom] = usePersistentState<CustomStock[]>(LS_CUSTOM, []);
  const customKeys = useMemo(() => custom.map((c) => c.symbol), [custom]);
  const { quotes, analytics, universe, status, waking, feed, ingestExternal, track, retry, loadSymbolEodHistory } = useMarketSocket(customKeys);
  const { data: backtest, error: btError } = useBacktest();

  const [holdings, setHoldings] = usePersistentState<Holding[]>(LS_HOLDINGS, []);
  const [history, setHistory] = usePersistentState<HistoryPoint[]>(LS_HISTORY, []);
  const [journal, setJournal] = usePersistentState<JournalEntry[]>(LS_JOURNAL, []);
  const [watch, setWatch] = usePersistentState<string[]>(LS_WATCH, STARTER_WATCH);
  const [view, setView] = usePersistentState<ViewMode>(LS_VIEW, "list");
  const [riskBudget, setRiskBudget] = usePersistentState<number>(LS_RISK, DEFAULT_RISK_BUDGET);
  const [colorBlind, setColorBlind] = usePersistentState<boolean>(LS_COLOR_BLIND, false);
  const [theme, setTheme] = usePersistentState<ThemeMode>(LS_THEME, "dark");

  // Per-profile isolation: keeps each account's portfolio, equity history, journal,
  // watchlist, custom symbols, risk budget & colour-blind preference strictly separate.
  type ProfileSnapshot = {
    holdings: Holding[];
    history: HistoryPoint[];
    journal: JournalEntry[];
    watch: string[];
    custom: CustomStock[];
    riskBudget: number;
    colorBlind: boolean;
  };
  const activeProfileIdRef = useRef<string>(getActivePaperUser()?.id ?? "guest");
  const isHydratingProfileRef = useRef(false);

  useEffect(() => {
    const syncProfile = () => {
      const nextId = getActivePaperUser()?.id ?? "guest";
      const prevId = activeProfileIdRef.current;
      if (nextId === prevId) return;

      isHydratingProfileRef.current = true;
      activeProfileIdRef.current = nextId;
      const saved = loadVaultPortfolioSnapshot<Partial<ProfileSnapshot>>(nextId);
      if (saved && typeof saved === "object") {
        setHoldings(Array.isArray(saved.holdings) ? saved.holdings : []);
        setHistory(Array.isArray(saved.history) ? saved.history : []);
        setJournal(Array.isArray(saved.journal) ? saved.journal : []);
        setWatch(Array.isArray(saved.watch) && saved.watch.length > 0 ? saved.watch : STARTER_WATCH);
        setCustom(Array.isArray(saved.custom) ? saved.custom : []);
        if (typeof saved.riskBudget === "number" && Number.isFinite(saved.riskBudget)) {
          setRiskBudget(saved.riskBudget);
        } else {
          setRiskBudget(DEFAULT_RISK_BUDGET);
        }
        if (typeof saved.colorBlind === "boolean") setColorBlind(saved.colorBlind);
      } else if (prevId !== "guest") {
        // Switching to a brand-new profile from another signed-in account: start clean (zero cross-account leak).
        setHoldings([]);
        setHistory([]);
        setJournal([]);
        setWatch(STARTER_WATCH);
        setCustom([]);
        setRiskBudget(DEFAULT_RISK_BUDGET);
      }
      window.setTimeout(() => {
        isHydratingProfileRef.current = false;
      }, 0);
    };

    window.addEventListener(PAPER_AUTH_EVENT, syncProfile);
    window.addEventListener("storage", syncProfile);
    return () => {
      window.removeEventListener(PAPER_AUTH_EVENT, syncProfile);
      window.removeEventListener("storage", syncProfile);
    };
  }, [setHoldings, setHistory, setJournal, setWatch, setCustom, setRiskBudget, setColorBlind]);

  useEffect(() => {
    if (isHydratingProfileRef.current) return;
    const snap: ProfileSnapshot = { holdings, history, journal, watch, custom, riskBudget, colorBlind };
    saveVaultPortfolioSnapshot(activeProfileIdRef.current, snap);
  }, [holdings, history, journal, watch, custom, riskBudget, colorBlind]);
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [friendshipOpen, setFriendshipOpen] = useState(false);
  const [friendshipReturnFocus, setFriendshipReturnFocus] = useState<HTMLElement | null>(null);

  useEffect(() => {
    document.documentElement.dataset.cb = colorBlind ? "true" : "false";
  }, [colorBlind]);

  useEffect(() => {
    document.documentElement.dataset.theme = "dark";
    if (theme !== "dark") setTheme("dark");
  }, [theme, setTheme]);

  useEffect(() => {
    prefetchRouteChunks();
  }, []);

  const routeInfo = useMemo(
    () => routeStateFromLocation(location.pathname, location.search, location.hash),
    [location.pathname, location.search, location.hash],
  );
  const workspace = routeInfo.workspace;
  const [selectedIndexKey, setSelectedIndexKey] = useState<string>(INDICES[0].key);
  const [pickedWorkbenchSymbol, setPickedWorkbenchSymbol] = useState<string>("RELIANCE.NS");
  const workbenchSymbol = routeInfo.sym ?? pickedWorkbenchSymbol;
  const [paletteOpen, setPaletteOpen] = useState(false);

  const [tab, setTab] = useState<SignalFilter>("all");
  const [group, setGroup] = useState<string>(() => {
    const sec = new URLSearchParams(location.search).get("sector");
    return sec || "All";
  });
  const [sort, setSort] = useState<SortKey>("default");
  const [rsiFilter, setRsiFilter] = useState<"all" | "oversold" | "neutral" | "overbought">(() => {
    const r = new URLSearchParams(location.search).get("rsi");
    return r === "oversold" || r === "neutral" || r === "overbought" ? r : "all";
  });
  const [trendFilter, setTrendFilter] = useState<"all" | "above_sma50" | "above_sma20">(() => {
    const t = new URLSearchParams(location.search).get("trend");
    return t === "above_sma50" || t === "above_sma20" ? t : "all";
  });
  const [query, setQuery] = useState(() => new URLSearchParams(location.search).get("q") || "");
  const screenerFilterKey = `${tab}|${group}|${rsiFilter}|${trendFilter}|${query}|${routeInfo.screenerBoard ?? "all"}`;
  const [screenerPage, setScreenerPage] = useState<{ key: string; limit: number }>({ key: "", limit: 50 });
  const screenerLimit = screenerPage.key === screenerFilterKey ? screenerPage.limit : 50;
  const [selected, setSelected] = useState<string | null>(null);
  const [showPortfolio, setShowPortfolio] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [waitElapsedSec, setWaitElapsedSec] = useState(0);
  const [hasHadData, setHasHadData] = useState(false);
  const [loadAnnouncement, setLoadAnnouncement] = useState("");
  const screenerSectionRef = useRef<HTMLElement | null>(null);
  const gridCols = useGridColumns(screenerSectionRef);

  const [lookupInput, setLookupInput] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const headerEl = document.querySelector<HTMLElement>(".t-header");
    let lastHeaderH = -1;
    const syncHeaderHeights = () => {
      const totalH = headerEl ? Math.round(headerEl.getBoundingClientRect().height) : 92;
      if (totalH !== lastHeaderH) {
        lastHeaderH = totalH;
        root.style.setProperty("--header-h", `${totalH}px`);
      }
      const dockEl = document.querySelector<HTMLElement>(".dock, .t-mobile-dock");
      const dockH = dockEl && dockEl.offsetParent !== null ? Math.round(dockEl.getBoundingClientRect().height) : 0;
      root.style.setProperty("--dock-h", `${dockH}px`);
    };
    syncHeaderHeights();
    window.addEventListener("resize", syncHeaderHeights, { passive: true });
    if (typeof ResizeObserver === "undefined" || !headerEl) {
      return () => window.removeEventListener("resize", syncHeaderHeights);
    }
    const ro = new ResizeObserver(syncHeaderHeights);
    ro.observe(headerEl);
    const dockEl = document.querySelector<HTMLElement>(".dock, .t-mobile-dock");
    if (dockEl) ro.observe(dockEl);
    return () => {
      window.removeEventListener("resize", syncHeaderHeights);
      ro.disconnect();
    };
  }, []);

  const pendingAnchorRef = useRef<string | null>(null);
  const prevPathRef = useRef<string | null>(null);

  useEffect(() => {
    const anchor = routeInfo.anchor || pendingAnchorRef.current;
    const isInitialMount = prevPathRef.current === null;
    const pathChanged = prevPathRef.current !== location.pathname;
    prevPathRef.current = location.pathname;

    if (anchor) {
      let tries = 0;
      let raf = 0;
      const scrollIfReady = () => {
        const el = document.getElementById(anchor);
        if (el) {
          pendingAnchorRef.current = null;
          el.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
        if (++tries < 25) raf = window.requestAnimationFrame(scrollIfReady);
      };
      raf = window.requestAnimationFrame(scrollIfReady);
      return () => window.cancelAnimationFrame(raf);
    }

    if (pathChanged || isInitialMount) {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      document.documentElement.scrollTop = 0;
      if (isInitialMount) return;
      let tries = 0;
      let raf = 0;
      const focusHeading = () => {
        const h1 = document.querySelector<HTMLElement>("main#main-content h1");
        if (h1) {
          if (!h1.hasAttribute("tabindex")) h1.setAttribute("tabindex", "-1");
          h1.focus({ preventScroll: true });
          return;
        }
        if (++tries < 20) raf = window.requestAnimationFrame(focusHeading);
      };
      raf = window.requestAnimationFrame(focusHeading);
      return () => window.cancelAnimationFrame(raf);
    }
  }, [location.pathname, routeInfo.anchor]);

  const navigateWorkspace = useCallback(
    (next: WorkspaceView, anchor?: string) => {
      pendingAnchorRef.current = anchor ?? null;
      runViewTransition(() => navigate(routePathFor(next, anchor, workbenchSymbol)));
    },
    [navigate, workbenchSymbol],
  );

  const navigateTarget = useCallback(
    (target: NavTarget) => {
      navigateWorkspace(target.workspace, target.anchor);
    },
    [navigateWorkspace],
  );

  const baseUniverse = universe.length >= 450 ? universe : ULTIMATE_INDIAN_MARKET_UNIVERSE;

  const stocks: Stock[] = useMemo(() => {
    const known = new Set(baseUniverse.map((s) => s.symbol));
    const extras: Stock[] = custom
      .filter((c) => !known.has(c.symbol))
      .map((c) => ({
        symbol: c.symbol,
        name: c.name,
        sector: "Custom",
        latest_close: 0,
        pct_change: 0,
        trajectory_outlook: "Neutral",
        sentiment_score: 0,
        custom: true,
      }));
    return [...extras, ...baseUniverse];
  }, [baseUniverse, custom]);

  const rows: Row[] = useMemo(
    () => stocks.map((stock) => rowFor(stock, quotes[stock.symbol], analytics[stock.symbol])),
    [stocks, quotes, analytics]
  );

  const signals = useMemo(() => {
    const out: Record<string, Signal | null> = {};
    for (const r of rows) out[r.stock.symbol] = r.signal;
    return out;
  }, [rows]);

  const watchSet = useMemo(() => new Set(watch), [watch]);
  const summary = useMemo(() => summarizePortfolio(holdings, quotes, stocks), [holdings, quotes, stocks]);
  const holdingBySym = useMemo(() => new Map(summary.rows.map((r) => [r.holding.symbol, r] as const)), [summary.rows]);
  const heldSet = useMemo(() => new Set(holdings.map((h) => h.symbol)), [holdings]);
  const histStats = useMemo(() => portfolioFromHistory(holdings, analytics), [holdings, analytics]);
  const missingSet = useMemo(() => new Set(feed.missing), [feed.missing]);

  // Keep highest seen price on holdings for trailing-stop alerts
  useEffect(() => {
    setHoldings((prev) => {
      let dirty = false;
      const next = prev.map((h) => {
        const ltp = quotes[h.symbol]?.ltp;
        if (!ltp || ltp <= h.peak) return h;
        dirty = true;
        return { ...h, peak: ltp };
      });
      return dirty ? next : prev;
    });
  }, [quotes, setHoldings]);

  // One daily portfolio snapshot for cumulative equity diagnostics
  useEffect(() => {
    if (holdings.length === 0 || !summary.hasLive) return;
    const today = istDate();
    setHistory((prev) => {
      const point: HistoryPoint = {
        d: today,
        v: Math.round(summary.value),
        i: Math.round(summary.invested),
      };
      const last = prev[prev.length - 1];
      if (last?.d === today) {
        if (last.v === point.v && last.i === point.i) return prev;
        return [...prev.slice(0, -1), point];
      }
      return [...prev, point].slice(-365);
    });
  }, [holdings.length, summary.hasLive, summary.value, summary.invested, setHistory]);

  // Browser notification when a trailing stop is crossed
  const alerted = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    for (const r of summary.rows) {
      if (r.stopHit && !alerted.current.has(r.holding.symbol)) {
        alerted.current.add(r.holding.symbol);
        new Notification(`${tickerOf(r.holding.symbol)} crossed trailing stop`, {
          body: `Last ${fmtCurrency(r.ltp)} · Stop ${fmtCurrency(r.stopPrice)} · P&L ${fmtPct(r.pnlPct)}`,
        });
      }
    }
  }, [summary.rows]);

  const applyTrade = useCallback(
    (symbol: string, side: "buy" | "sell", qty: number, price: number) => {
      if (!(qty > 0) || !(price > 0)) return;
      let realized: number | undefined;
      setHoldings((prev) => {
        const i = prev.findIndex((h) => h.symbol === symbol);
        if (side === "buy") {
          if (i < 0) return [...prev, { symbol, qty, avgPrice: price, peak: price }];
          const h = prev[i];
          const nq = h.qty + qty;
          return prev.map((x, k) =>
            k === i ? { ...h, qty: nq, avgPrice: (h.avgPrice * h.qty + price * qty) / nq, peak: Math.max(h.peak, price) } : x
          );
        }
        if (i < 0) return prev;
        const h = prev[i];
        const sold = Math.min(h.qty, qty);
        realized = (price - h.avgPrice) * sold;
        const nq = h.qty - sold;
        return nq <= 0 ? prev.filter((_, k) => k !== i) : prev.map((x, k) => (k === i ? { ...h, qty: nq } : x));
      });
      setJournal((prev) => [...prev, { t: Date.now(), symbol, side, qty, price, realized }].slice(-500));
    },
    [setHoldings, setJournal]
  );

  const exportBackup = useCallback(() => {
    downloadBackup({
      app: "caveatemptor",
      version: 1,
      exportedAt: new Date().toISOString(),
      holdings,
      history,
      journal,
      watch,
      custom,
      riskBudget,
    });
  }, [holdings, history, journal, watch, custom, riskBudget]);

  const importBackup = useCallback(
    (text: string): string => {
      const res = parseBackup(text);
      if (!res.ok) return res.reason;
      const d = res.data;
      setHoldings(d.holdings);
      setHistory(d.history);
      setJournal(d.journal);
      if (d.watch.length > 0) setWatch(d.watch);
      setCustom(d.custom);
      setRiskBudget(d.riskBudget);
      return `Restored ${d.holdings.length} holdings and ${d.journal.length} journal entries.`;
    },
    [setHoldings, setHistory, setJournal, setWatch, setCustom, setRiskBudget]
  );

  const toggleWatch = useCallback(
    (symbol: string) => setWatch((w) => (w.includes(symbol) ? w.filter((x) => x !== symbol) : [...w, symbol])),
    [setWatch]
  );

  const doLookup = useCallback(
    async (explicit?: string) => {
      const clean = (explicit ?? lookupInput).trim().toUpperCase().replace(/\.NS$/, "");
      if (!clean || lookupBusy) return;
      setLookupBusy(true);
      setLookupMsg(null);
      try {
        const res = await lookupSymbol(clean);
        ingestExternal(res);
        setCustom((c) => (c.some((x) => x.symbol === res.key) ? c : [{ symbol: res.key, name: res.name }, ...c]));
        track([res.key]);
        setLookupInput("");
        setPickedWorkbenchSymbol(res.key);
        setSelected(res.key);
        setLookupMsg({ tone: "ok", text: `Added ${res.name} (${tickerOf(res.key)})` });
      } catch (e) {
        setLookupMsg({ tone: "bad", text: e instanceof Error ? e.message : "Lookup failed." });
      } finally {
        setLookupBusy(false);
      }
    },
    [lookupInput, lookupBusy, ingestExternal, setCustom, track]
  );

  const removeCustom = useCallback(
    (symbol: string) => {
      setCustom((c) => c.filter((x) => x.symbol !== symbol));
      if (selected === symbol) setSelected(null);
    },
    [setCustom, selected]
  );

  const stats = useMemo(() => {
    let advances = 0;
    let declines = 0;
    let unchanged = 0;
    let growth = 0;
    let sells = 0;
    let scored = 0;
    let sum = 0;
    let withHistory = 0;
    let aboveSma20 = 0;
    let aboveSma50 = 0;
    let smaTotal = 0;
    let highs52 = 0;
    let lows52 = 0;
    const nearHighs: Row[] = [];
    const nearLows: Row[] = [];
    const gMap = new Map<string, { pcts: number[]; adv: number; total: number }>(
      GROUP_ORDER.map((g) => [g, { pcts: [], adv: 0, total: 0 }])
    );

    for (const r of rows) {
      const a = analytics[r.stock.symbol];
      if (a?.hist.length) withHistory++;
      if (!r.quote) continue;
      sum += r.pct;
      if (r.pct > 0.05) advances++;
      else if (r.pct < -0.05) declines++;
      else unchanged++;
      if (a?.sma20 != null && a?.sma50 != null) {
        smaTotal++;
        if (r.price >= a.sma20) aboveSma20++;
        if (r.price >= a.sma50) aboveSma50++;
      }
      const hi52 = r.quote.y52h ?? a?.hi52 ?? null;
      const lo52 = r.quote.y52l ?? a?.lo52 ?? null;
      if (hi52 != null && hi52 > 0 && r.price >= hi52 * 0.99) {
        highs52++;
        nearHighs.push(r);
      }
      if (lo52 != null && lo52 > 0 && r.price <= lo52 * 1.01) {
        lows52++;
        nearLows.push(r);
      }
      if (r.signal) {
        if (!r.signal.partial) scored++;
        if (isBuy(r.signal.verdict)) growth++;
        if (isSell(r.signal.verdict)) sells++;
      }
      const g = groupOf(r.stock);
      if (!gMap.has(g)) gMap.set(g, { pcts: [], adv: 0, total: 0 });
      const bucket = gMap.get(g)!;
      bucket.pcts.push(r.pct);
      bucket.total++;
      if (r.pct > 0.05) bucket.adv++;
    }

    const priced = advances + declines + unchanged;
    const withPrice = rows.filter((r) => r.quote);
    const byPct = [...withPrice].sort((a, b) => b.pct - a.pct);
    const gainers = byPct.filter((r) => r.pct > 0).slice(0, 6);
    const losers = byPct
      .filter((r) => r.pct < 0)
      .slice(-6)
      .reverse();
    const active = [...withPrice]
      .filter((r) => (r.quote?.volume ?? 0) > 0)
      .sort((a, b) => b.price * (b.quote?.volume ?? 0) - a.price * (a.quote?.volume ?? 0))
      .slice(0, 6);
    const sectors = [...gMap.entries()]
      .map(([name, s]) => ({
        name,
        avg: average(s.pcts),
        count: s.total,
        advPct: s.total > 0 ? Math.round((s.adv / s.total) * 100) : 0,
      }))
      .filter((s) => s.count > 0 && s.name !== "Custom")
      .sort((a, b) => (b.avg ?? -99) - (a.avg ?? -99));

    nearHighs.sort((a, b) => b.pct - a.pct);
    nearLows.sort((a, b) => a.pct - b.pct);

    return {
      advances,
      declines,
      unchanged,
      priced,
      withHistory,
      aboveSma20,
      aboveSma50,
      smaTotal,
      highs52,
      lows52,
      nearHighs: nearHighs.slice(0, 6),
      nearLows: nearLows.slice(0, 6),
      avg: priced ? sum / priced : null,
      growth,
      sells,
      scored,
      gainers,
      losers,
      active,
      sectors,
    };
  }, [rows, analytics]);

  const groupChoices = useMemo(() => {
    const present = new Set(stocks.map(groupOf));
    return ["All", ...GROUP_ORDER.filter((g) => present.has(g))];
  }, [stocks]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (tab === "watch" && !watchSet.has(r.stock.symbol)) return false;
      if (tab === "growth" && (!r.signal || !isBuy(r.signal.verdict))) return false;
      if (tab === "sell" && (!r.signal || !isSell(r.signal.verdict))) return false;
      if (group !== "All" && groupOf(r.stock) !== group) return false;
      const a = analytics[r.stock.symbol];
      if (rsiFilter !== "all") {
        const rsi = a?.rsi;
        if (rsi == null) return false;
        if (rsiFilter === "oversold" && rsi > 30) return false;
        if (rsiFilter === "neutral" && (rsi <= 30 || rsi >= 70)) return false;
        if (rsiFilter === "overbought" && rsi < 70) return false;
      }
      if (trendFilter !== "all") {
        if (!r.quote || r.price <= 0) return false;
        if (trendFilter === "above_sma50" && (a?.sma50 == null || r.price < a.sma50)) return false;
        if (trendFilter === "above_sma20" && (a?.sma20 == null || r.price < a.sma20)) return false;
      }
      if (q) {
        const hay = `${r.stock.name} ${r.stock.symbol} ${r.stock.sector}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sort === "gainers") return [...list].sort((a, b) => b.pct - a.pct);
    if (sort === "losers") return [...list].sort((a, b) => a.pct - b.pct);
    if (sort === "score") return [...list].sort((a, b) => (b.signal?.score ?? -1) - (a.signal?.score ?? -1));
    if (sort === "turnover") return [...list].sort((a, b) => (b.quote?.volume ?? 0) - (a.quote?.volume ?? 0));
    if (sort === "price") return [...list].sort((a, b) => b.price - a.price);
    if (sort === "name") return [...list].sort((a, b) => a.stock.name.localeCompare(b.stock.name));
    return list;
  }, [rows, tab, group, sort, query, watchSet, rsiFilter, trendFilter, analytics]);

  const groups: Group[] = useMemo(() => {
    if (sort !== "default" || group !== "All" || tab === "watch") {
      return [{ name: null, rows: visible, avg: average(visible.filter((r) => r.quote).map((r) => r.pct)) }];
    }
    const buckets = new Map<string, Row[]>();
    for (const r of visible) {
      const g = groupOf(r.stock);
      if (!buckets.has(g)) buckets.set(g, []);
      buckets.get(g)!.push(r);
    }
    return GROUP_ORDER.filter((g) => buckets.has(g)).map((name) => {
      const gr = buckets.get(name)!;
      return { name, rows: gr, avg: average(gr.filter((r) => r.quote).map((r) => r.pct)) };
    });
  }, [visible, sort, group, tab]);

  const flaggedSell = useMemo(() => rows.filter((r) => r.signal && isSell(r.signal.verdict)), [rows]);
  const heldSell = useMemo(
    () => flaggedSell.filter((r) => holdingBySym.has(r.stock.symbol)),
    [flaggedSell, holdingBySym]
  );

  const selectedIndex = useMemo(() => visible.findIndex((r) => r.stock.symbol === selected), [visible, selected]);
  const selectedRow = useMemo(() => rows.find((r) => r.stock.symbol === selected) ?? null, [rows, selected]);
  const watchRows = useMemo(() => rows.filter((r) => watchSet.has(r.stock.symbol)), [rows, watchSet]);
  const workbenchRow = useMemo(
    () => rows.find((r) => r.stock.symbol === workbenchSymbol) ?? rows[0] ?? null,
    [rows, workbenchSymbol]
  );

  const ensureStockHistory = useCallback(
    async (symbol: string) => {
      const loadedStatic = await loadSymbolEodHistory(symbol);
      if (loadedStatic) return;
      const res = await lookupSymbol(symbol);
      ingestExternal(res);
    },
    [loadSymbolEodHistory, ingestExternal]
  );

  const stepSelected = useCallback(
    (delta: number) => {
      if (visible.length === 0) return;
      const i = selectedIndex < 0 ? 0 : (selectedIndex + delta + visible.length) % visible.length;
      setSelected(visible[i].stock.symbol);
    },
    [visible, selectedIndex]
  );

  const open = useCallback((symbol: string) => setSelected(symbol), []);

  const openWorkbench = useCallback(
    (symbol: string) => {
      setSelected(null);
      setPickedWorkbenchSymbol(symbol);
      navigate(routePathFor("workbench", undefined, symbol));
    },
    [navigate],
  );

  const drillSector = useCallback(
    (sector: string, target: "heatmap" | "screener") => {
      setGroup(sector);
      setTab("all");
      if (target === "heatmap") setView("heatmap");
      else if (view === "heatmap") setView("list");
      navigateWorkspace(target);
    },
    [view, setView, navigateWorkspace]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (e.key === "Escape") {
        if (showHelp) setShowHelp(false);
        else if (paletteOpen) setPaletteOpen(false);
        else if (showPortfolio) setShowPortfolio(false);
        else if (selected) setSelected(null);
        return;
      }
      if (showHelp || showPortfolio || paletteOpen) return;
      if (e.key === "?" && !typing) {
        e.preventDefault();
        setShowHelp(true);
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        setPaletteOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (!selected && !typing) {
        if (e.key === "1") {
          setView("board");
          if (workspace === "heatmap") navigateWorkspace("screener");
        } else if (e.key === "2") {
          setView("list");
          if (workspace === "heatmap") navigateWorkspace("screener");
        } else if (e.key === "3") {
          setView("heatmap");
          if (workspace === "screener") navigateWorkspace("heatmap");
        }
      } else if (selected && !typing) {
        if (e.key === "ArrowLeft") stepSelected(-1);
        if (e.key === "ArrowRight") stepSelected(1);
        if (e.key === "s" || e.key === "S") toggleWatch(selected);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, showHelp, showPortfolio, paletteOpen, stepSelected, setView, toggleWatch, workspace, navigateWorkspace]);

  const trackedCount = feed.universeCount > 0 ? feed.universeCount : baseUniverse.length;
  const isColdStartWaking = stats.priced === 0 && waitElapsedSec >= 10;

  useEffect(() => {
    if (stats.priced > 0) {
      const id = requestAnimationFrame(() => {
        if (!hasHadData) {
          setHasHadData(true);
          setLoadAnnouncement(`Market data loaded: ${fmtNum(stats.priced)} of ${fmtNum(trackedCount)} stocks priced.`);
        }
      });
      return () => cancelAnimationFrame(id);
    }
    const timer = window.setInterval(() => setWaitElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [stats.priced, hasHadData, trackedCount]);
  const evidence = evidenceOf(backtest);
  const filtersActive =
    tab !== "all" ||
    group !== "All" ||
    sort !== "default" ||
    rsiFilter !== "all" ||
    trendFilter !== "all" ||
    query.trim() !== "";

  const exportScreenerCsv = useCallback(() => {
    const headers = ["Symbol", "Name", "Sector", "Price", "ChangePct", "RSI14", "SMA20", "SMA50", "Verdict", "Score"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      headers.join(","),
      ...visible.map((r) => {
        const a = analytics[r.stock.symbol];
        return [
          tickerOf(r.stock.symbol),
          r.stock.name,
          groupOf(r.stock),
          r.quote ? r.price.toFixed(2) : "",
          r.quote ? r.pct.toFixed(2) : "",
          a?.rsi != null ? a.rsi.toFixed(1) : "",
          a?.sma20 != null ? a.sma20.toFixed(2) : "",
          a?.sma50 != null ? a.sma50.toFixed(2) : "",
          r.signal?.verdict ?? "",
          r.signal?.score ?? "",
        ]
          .map(esc)
          .join(",");
      }),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `caveat-emptor-screener-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [visible, analytics]);
  useEffect(() => {
    const asOf = feed.eodMeta?.asOf ? ` (${feed.eodMeta.asOf})` : "";
    const metaMap: Record<WorkspaceView, { title: string; desc: string }> = {
      overview: {
        title: `Caveat Emptor — NIFTY 500 Market Breadth, Signals & Provenance${asOf}`,
        desc: "Live and end-of-day NIFTY 500 breadth, index levels, technical indicators, and source-aware quote freshness.",
      },
      markets: {
        title: `Indian Markets Today — Indices, Breadth & Movers${asOf} | Caveat Emptor`,
        desc: "Indian market overview with NIFTY indices, advancers/decliners breadth, near-52-week counts, and unusual volume movers.",
      },
      movers: {
        title: `Top Movers — Caveat Emptor${asOf}`,
        desc: "Session rankings by momentum, day change, volume surge, and 52-week proximity.",
      },
      heatmap: {
        title: `NIFTY 500 Sector Heatmap${asOf} | Caveat Emptor`,
        desc: "Interactive squarified treemap of NIFTY 500 stocks grouped by sector with Day %, Volume ratio, and 52W position views.",
      },
      screener: {
        title: `NIFTY 500 Stock Screener — Momentum, Volume & Relative Strength${asOf} | Caveat Emptor`,
        desc: "Rank and filter NIFTY 500 stocks by momentum, 20-day volume ratio, relative strength, and sector rotation.",
      },
      workbench: {
        title: `${tickerOf(workbenchSymbol)} Chart & Technicals${asOf} | Caveat Emptor`,
        desc: `OHLC Candlestick chart, volume, SMA 20/50, RSI(14), and technical context for ${tickerOf(workbenchSymbol)} on Caveat Emptor.`,
      },
      portfolio: {
        title: "Paper Portfolio Risk Manager | Caveat Emptor",
        desc: "Browser-local simulated paper portfolio with trailing stops, risk sizing, and trade journal.",
      },
      research: {
        title: "Backtest & Signal Track Record | Caveat Emptor",
        desc: "Out-of-sample walk-forward signal backtest metrics net of Indian delivery transaction costs.",
      },
      ipo: {
        title: "IPO Centre | Caveat Emptor",
        desc: "Indian primary market IPO schedule and official allotment links.",
      },
      news: {
        title: "Indian Market News | Caveat Emptor",
        desc: "Google News RSS headlines for Indian equities and indices. Caveat Emptor does not edit or endorse them.",
      },
      health: {
        title: "Data Health & Provider Diagnostics | Caveat Emptor",
        desc: "Live quote provider status, circuit breakers, freshness thresholds, and end-of-day archive telemetry.",
      },
      about: {
        title: "About, Team, Privacy & Data Health | Caveat Emptor",
        desc: "About Caveat Emptor, team contacts, privacy architecture, data sources, and provider health diagnostics.",
      },
    };
    const info = metaMap[workspace];
    document.title = info.title;
    const descEl = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (descEl) descEl.content = info.desc;
  }, [workspace, workbenchSymbol, feed.eodMeta?.asOf]);

  const modalActive = Boolean(selectedRow || (showPortfolio && workspace !== "portfolio") || showHelp || paletteOpen);

  return (
    <div className="app">
      <div className="t-shell" inert={modalActive || undefined}>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>

        <div className="t-main-col">
          <TopCommandBar
            quotes={quotes}
            status={status}
            waking={waking}
            feed={feed}
            selectedIndexKey={selectedIndexKey}
            onSelectIndex={(k) => {
              setSelectedIndexKey(k);
              if (workspace !== "overview") navigateWorkspace("overview");
            }}
            view={workspace}
            onNavigate={navigateWorkspace}
            theme={theme}
            onToggleTheme={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
            colorBlind={colorBlind}
            onToggleColorBlind={() => setColorBlind((prev) => !prev)}
            onOpenPalette={() => setPaletteOpen(true)}
            onOpenHelp={() => setShowHelp(true)}
            onOpenPortfolio={() => {
              setShowPortfolio(false);
              navigateWorkspace("portfolio");
            }}
            onOpenWatchlist={() => setWatchlistOpen(true)}
            watchCount={watchRows.length}
            holdingsCount={holdings.length}
            lookupInput={lookupInput}
            setLookupInput={setLookupInput}
            lookupBusy={lookupBusy}
            lookupMsg={lookupMsg}
            onSubmitLookup={() => {
              void doLookup();
            }}
          />

          <main id="main-content" className="t-workspace" tabIndex={-1}>
            <div className="sr-only" aria-live="polite">
              {loadAnnouncement}
            </div>

            {status === "offline" && !hasHadData && !feed.eodMeta && waitElapsedSec >= 1 && (
              <div className="notice" role="status">
                <span className="status-icon" aria-hidden="true">⊗</span>
                <span>Live feed unavailable. Retrying automatically…</span>
                <button type="button" className="alert-btn" onClick={retry}>
                  Try again
                </button>
              </div>
            )}

            {feed.source === "none" && status === "live" && !feed.eodMeta && (
              <div className="notice" role="status">
                <span className="status-icon" aria-hidden="true">⚠</span>
                <span>
                  Live feed temporarily unavailable. Retrying automatically.
                </span>
              </div>
            )}

            {workspace === "screener" && (
              <AlertBanner
                flagged={flaggedSell}
                held={heldSell}
                onOpen={open}
                onShow={() => {
                  setTab("sell");
                  setGroup("All");
                  navigateWorkspace("screener");
                }}
              />
            )}

            {isColdStartWaking && (workspace === "overview" || workspace === "screener" || workspace === "heatmap") && (
              <div className="cold-start-card" role="status" aria-busy="true" style={{ marginBottom: 14 }}>
                <p className="cold-start-title">Waking the data server. The first load can take up to a minute.</p>
                <p className="muted small num">Elapsed: {waitElapsedSec}s</p>
                {waitElapsedSec >= 60 && (
                  <button type="button" className="btn btn-accent" onClick={retry}>
                    Retry
                  </button>
                )}
              </div>
            )}

            <div key={workspace} className="ws-view-enter">
              {workspace === "overview" && (
              <PanelErrorBoundary title="Market Overview">
                <Suspense fallback={<div className="panel" role="status" aria-busy="true"><p className="muted">Loading overview…</p></div>}>
                  <OverviewWorkspace
                    quotes={quotes}
                    analytics={analytics}
                    rows={rows}
                    selectedIndexKey={selectedIndexKey}
                    onSelectIndex={setSelectedIndexKey}
                    advances={stats.advances}
                    declines={stats.declines}
                    unchanged={stats.unchanged}
                    avg={stats.avg}
                    total={trackedCount}
                    growth={stats.growth}
                    sells={stats.sells}
                    aboveSma20={stats.aboveSma20}
                    aboveSma50={stats.aboveSma50}
                    smaTotal={stats.smaTotal}
                    nearHighs={stats.nearHighs}
                    nearLows={stats.nearLows}
                    gainers={stats.gainers}
                    losers={stats.losers}
                    active={stats.active}
                    sectors={stats.sectors}
                    evidence={evidence}
                    feed={feed}
                    onOpenStock={open}
                    onWorkbenchStock={openWorkbench}
                    onDrillSector={drillSector}
                    onNavigate={navigateWorkspace}
                  />
                </Suspense>
              </PanelErrorBoundary>
            )}

            {workspace === "movers" && (
              <PanelErrorBoundary title="Top Movers">
                <Suspense fallback={<div className="panel" role="status" aria-busy="true"><p className="muted">Loading Top Movers…</p></div>}>
                  <TopMoversPage
                    rows={rows}
                    analytics={analytics}
                    sectors={stats.sectors}
                    feed={feed}
                    onOpenStock={open}
                    onWorkbenchStock={openWorkbench}
                  />
                </Suspense>
              </PanelErrorBoundary>
            )}

            {workspace === "markets" && (
              <PanelErrorBoundary title="Indian Markets Today">
                <Suspense fallback={<div className="panel" role="status" aria-busy="true"><p className="muted">Loading markets…</p></div>}>
                  <MarketsPage
                    quotes={quotes}
                    analytics={analytics}
                    rows={rows}
                    advances={stats.advances}
                    declines={stats.declines}
                    unchanged={stats.unchanged}
                    total={trackedCount}
                    nearHighs={stats.nearHighs.length}
                    nearLows={stats.nearLows.length}
                    gainers={stats.gainers}
                    losers={stats.losers}
                    feed={feed}
                    onOpenStock={open}
                    onEnsureHistory={ensureStockHistory}
                  />
                </Suspense>
              </PanelErrorBoundary>
            )}

            {workspace === "workbench" && workbenchRow && (
              <PanelErrorBoundary title="Stock Workbench">
                <Suspense fallback={<div className="panel" role="status" aria-busy="true"><p className="muted">Loading chart workbench…</p></div>}>
                  <WorkbenchView
                  stockRow={workbenchRow}
                  allRows={rows}
                  watchSet={watchSet}
                  quotes={quotes}
                  analyticsMap={analytics}
                  ana={analytics[workbenchRow.stock.symbol]}
                  holdingRow={holdingBySym.get(workbenchRow.stock.symbol)}
                  starred={watchSet.has(workbenchRow.stock.symbol)}
                  feed={feed}
                  sectorAvgPct={stats.sectors.find((s) => s.name === groupOf(workbenchRow.stock))?.avg ?? null}
                  riskBudget={riskBudget}
                  setRiskBudget={setRiskBudget}
                  onSelectStock={openWorkbench}
                  onStar={toggleWatch}
                  onTrade={applyTrade}
                  onPortfolio={() => navigateWorkspace("portfolio")}
                  onEnsureHistory={ensureStockHistory}
                  />
                </Suspense>
              </PanelErrorBoundary>
            )}

            {(workspace === "screener" || workspace === "heatmap") && (
              <PanelErrorBoundary title="Stock Screener">
                <section
                ref={screenerSectionRef}
                id={workspace === "heatmap" ? "heatmap" : "market-board"}
                aria-label={workspace === "heatmap" ? "NIFTY 500 Sector Heatmap" : "NIFTY 500 Stock Screener"}
                aria-busy={stats.priced === 0}
              >
                <header className="ws-head">
                  <div>
                    <span className="section-eyebrow">MARKET</span>
                    <h1 className="ws-title">
                      {workspace === "heatmap" ? (<>The NIFTY 500, <em>sector by sector.</em></>) : (<>Every stock, <em>one view.</em></>)}
                    </h1>
                    <p className="ws-sub">
                      {workspace === "heatmap"
                        ? "Session return and traded value, mapped by sector. Select any block for its chart and signals."
                        : "Move between board, list and heatmap. Select any stock for its chart and signals."}
                    </p>
                  </div>
                  <label className="ws-screener-search" role="search">
                    <span className="sr-only">Filter universe</span>
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Filter symbols, companies, sectors…"
                    />
                  </label>
                </header>

                {workspace !== "heatmap" && (
                  <>
                <div className="controls">
                  <div className="tabs" role="tablist" aria-label="Signal filter">
                    <button
                      role="tab"
                      aria-selected={tab === "all"}
                      className={tab === "all" ? "tab-on" : ""}
                      onClick={() => setTab("all")}
                    >
                      All ({stocks.length})
                    </button>
                    <button
                      role="tab"
                      aria-selected={tab === "watch"}
                      className={tab === "watch" ? "tab-on" : ""}
                      onClick={() => setTab("watch")}
                    >
                      Watchlist ({watch.length})
                    </button>
                    <button
                      role="tab"
                      aria-selected={tab === "growth"}
                      className={tab === "growth" ? "tab-on" : ""}
                      onClick={() => setTab("growth")}
                    >
                      Uptrend setups ({stats.growth})
                    </button>
                    <button
                      role="tab"
                      aria-selected={tab === "sell"}
                      className={tab === "sell" ? "tab-on" : ""}
                      onClick={() => setTab("sell")}
                    >
                      Downtrend setups ({stats.sells})
                    </button>
                  </div>

                  <div className="controls-right">
                    <label className="select-wrap">
                      <span>Sort</span>
                      <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                        <option value="default">Sector order</option>
                        <option value="gainers">Top gainers</option>
                        <option value="losers">Top losers</option>
                        <option value="score">Quant score</option>
                        <option value="turnover">Turnover</option>
                        <option value="price">Price: high to low</option>
                        <option value="name">Name A–Z</option>
                      </select>
                    </label>
                    {workspace === "screener" && (
                      <div className="seg" role="group" aria-label="View">
                        <button type="button" className={view === "list" ? "seg-on" : ""} aria-pressed={view === "list"} onClick={() => setView("list")}>
                          Table
                        </button>
                        <button type="button" className={view === "board" ? "seg-on" : ""} aria-pressed={view === "board"} onClick={() => setView("board")}>
                          Cards
                        </button>
                        <button
                          type="button"
                          className={view === "heatmap" ? "seg-on" : ""}
                          aria-pressed={view === "heatmap"}
                          onClick={() => {
                            setView("heatmap");
                            navigateWorkspace("heatmap");
                          }}
                        >
                          Heatmap
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="screener-filters" role="group" aria-label="Technical screener filters">
                  <label className="select-wrap">
                    <span>RSI(14)</span>
                    <select value={rsiFilter} onChange={(e) => setRsiFilter(e.target.value as typeof rsiFilter)}>
                      <option value="all">All RSI</option>
                      <option value="oversold">Oversold (&le; 30)</option>
                      <option value="neutral">Neutral (30–70)</option>
                      <option value="overbought">Overbought (&ge; 70)</option>
                    </select>
                  </label>
                  <label className="select-wrap">
                    <span>Trend</span>
                    <select value={trendFilter} onChange={(e) => setTrendFilter(e.target.value as typeof trendFilter)}>
                      <option value="all">All trends</option>
                      <option value="above_sma50">Above SMA50</option>
                      <option value="above_sma20">Above SMA20</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={exportScreenerCsv}
                    disabled={visible.length === 0}
                    title="Export filtered stocks as CSV"
                  >
                    Export CSV ({visible.length})
                  </button>
                  <div className="filter-chips">
                    {rsiFilter !== "all" && (
                      <button type="button" className="filter-chip" onClick={() => setRsiFilter("all")}>
                        RSI: {rsiFilter} ×
                      </button>
                    )}
                    {trendFilter !== "all" && (
                      <button type="button" className="filter-chip" onClick={() => setTrendFilter("all")}>
                        Trend: {trendFilter === "above_sma50" ? "Above SMA50" : "Above SMA20"} ×
                      </button>
                    )}
                  </div>
                </div>

                <div className="chips" role="group" aria-label="Sector">
                  {groupChoices.map((g) => (
                    <button key={g} className={`chip ${group === g ? "chip-on" : ""}`} onClick={() => setGroup(g)}>
                      {g}
                    </button>
                  ))}
                  {filtersActive && (
                    <button
                      className="reset-pill"
                      onClick={() => {
                        setTab("all");
                        setGroup("All");
                        setSort("default");
                        setRsiFilter("all");
                        setTrendFilter("all");
                        setQuery("");
                      }}
                    >
                      Reset filters
                    </button>
                  )}
                </div>
                  </>
                )}

                {custom.length > 0 && (
                  <div className="custom-row">
                    <span className="muted small">Added on demand:</span>
                    {custom.map((c) => (
                      <span key={c.symbol} className="custom-chip">
                        <button onClick={() => openWorkbench(c.symbol)}>{tickerOf(c.symbol)}</button>
                        <button aria-label={`Remove ${c.name}`} onClick={() => removeCustom(c.symbol)}>
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <p className="signal-disclaimer">
                  Caveat Emptor is not registered with SEBI as an investment adviser or research analyst. Nothing on this site is
                  investment advice or a recommendation to buy or sell any security.
                </p>

                {visible.length === 0 && !isColdStartWaking ? (
                  <div className="empty">
                    {query.trim()
                      ? `No stocks match “${query.trim()}”. Try a company name or NSE symbol.`
                      : "No stocks match the current filters."}{" "}
                    <button
                      type="button"
                      className="link"
                      onClick={() => {
                        setTab("all");
                        setGroup("All");
                        setRsiFilter("all");
                        setTrendFilter("all");
                        setQuery("");
                      }}
                    >
                      Clear search
                    </button>
                  </div>
                ) : workspace === "heatmap" || view === "heatmap" ? (
                  <Suspense fallback={<div className="panel" role="status" aria-busy="true"><p className="muted">Loading heatmap…</p></div>}>
                    <StockHeatmap
                      rows={workspace === "heatmap" && !query.trim() ? rows : visible}
                      analytics={analytics}
                      feed={feed}
                      selected={selected}
                      onOpen={open}
                      activeSectorSlug={routeInfo.heatmapSector ?? null}
                      activeIndexSlug={routeInfo.heatmapIndex ?? null}
                    />
                  </Suspense>
                ) : workspace === "screener" ? (
                  <Suspense fallback={<div className="panel" role="status" aria-busy="true"><p className="muted">Loading screener…</p></div>}>
                    <ScreenerBoards
                      board={routeInfo.screenerBoard ?? "all"}
                      allRows={rows}
                      filteredRows={visible}
                      analytics={analytics}
                      feed={feed}
                      selected={selected}
                      group={group}
                      rsiFilter={rsiFilter}
                      trendFilter={trendFilter}
                      query={query}
                      onOpen={open}
                      onApplyScreen={(s) => {
                        setGroup(s.group);
                        setRsiFilter(s.rsiFilter);
                        setTrendFilter(s.trendFilter);
                        setQuery(s.query);
                        navigate(s.board === "all" ? "/screener" : `/screener/${s.board}`);
                      }}
                      onPickRotationSector={(sectorName) => {
                        setGroup("All");
                        setQuery(sectorName);
                        navigate("/screener/momentum");
                      }}
                    >
                      {view === "list" ? (
                        <>
                          <StockTable
                            rows={visible.slice(0, screenerLimit)}
                            groups={[{ name: null, avg: null, rows: visible.slice(0, screenerLimit) }]}
                            missingSet={missingSet}
                            watchSet={watchSet}
                            heldSet={heldSet}
                            feed={feed}
                            selected={selected}
                            sort={sort}
                            onSort={setSort}
                            onOpen={open}
                            onStar={toggleWatch}
                          />
                          {visible.length > screenerLimit && (
                            <div className="sc-more-wrap">
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={() => setScreenerPage({ key: screenerFilterKey, limit: screenerLimit + 50 })}
                              >
                                Show {Math.min(50, visible.length - screenerLimit)} more · {visible.length - screenerLimit} left
                              </button>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="grid">
                            {visible.slice(0, screenerLimit).map((r) => {
                              const held = holdingBySym.get(r.stock.symbol);
                              return (
                                <Tile
                                  key={r.stock.symbol}
                                  row={r}
                                  hist={analytics[r.stock.symbol]?.hist}
                                  unavailable={missingSet.has(r.stock.symbol)}
                                  starred={watchSet.has(r.stock.symbol)}
                                  held={Boolean(held)}
                                  feed={feed}
                                  active={selected === r.stock.symbol}
                                  onOpen={open}
                                  onStar={toggleWatch}
                                />
                              );
                            })}
                          </div>
                          {visible.length > screenerLimit && (
                            <div className="sc-more-wrap">
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={() => setScreenerPage({ key: screenerFilterKey, limit: screenerLimit + 50 })}
                              >
                                Show {Math.min(50, visible.length - screenerLimit)} more · {visible.length - screenerLimit} left
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </ScreenerBoards>
                  </Suspense>
                ) : view === "list" ? (
                  <StockTable
                    rows={visible}
                    groups={groups}
                    missingSet={missingSet}
                    watchSet={watchSet}
                    heldSet={heldSet}
                    feed={feed}
                    selected={selected}
                    sort={sort}
                    onSort={setSort}
                    onOpen={open}
                    onStar={toggleWatch}
                  />
                ) : (
                  groups.map((grp, grpIdx) => (
                    <section key={grp.name ?? "flat"} className="section">
                      {grp.name && (
                        <header className="section-head">
                          <h2>{grp.name}</h2>
                          <span className="muted small num">{fmtNum(grp.rows.length)}</span>
                          {grp.avg !== null && (
                            <span className={`section-avg ${dirClass(dirOf(grp.avg))}`}>{fmtDirPct(grp.avg)}</span>
                          )}
                        </header>
                      )}

                      <WindowedSectorGrid count={grp.rows.length} cols={gridCols} initialVisible={grpIdx < 2}>
                        {grp.rows.map((r) => {
                          const held = holdingBySym.get(r.stock.symbol);
                          return (
                            <Tile
                              key={r.stock.symbol}
                              row={r}
                              hist={analytics[r.stock.symbol]?.hist}
                              unavailable={missingSet.has(r.stock.symbol)}
                              starred={watchSet.has(r.stock.symbol)}
                              held={Boolean(held)}
                              feed={feed}
                              active={selected === r.stock.symbol}
                              onOpen={open}
                              onStar={toggleWatch}
                            />
                          );
                        })}
                      </WindowedSectorGrid>
                    </section>
                  ))
                )}
                </section>
              </PanelErrorBoundary>
            )}

            {workspace === "news" && (
              <PanelErrorBoundary title="Indian Market News">
                <Suspense fallback={<div className="panel" role="status" aria-busy="true"><p className="muted">Loading news…</p></div>}>
                  <NewsPage />
                </Suspense>
              </PanelErrorBoundary>
            )}

            {workspace === "health" && (
              <PanelErrorBoundary title="Data Health">
                <Suspense fallback={<div className="panel" role="status" aria-busy="true"><p className="muted">Loading data health…</p></div>}>
                  <SystemHealthView
                    feed={feed}
                    status={status}
                    priced={stats.priced}
                    total={trackedCount}
                    withHistory={stats.withHistory}
                    missing={feed.missing}
                    stale={feed.stale}
                    theme={theme}
                    onSetTheme={setTheme}
                    colorBlind={colorBlind}
                    onToggleColorBlind={() => setColorBlind((prev) => !prev)}
                    onOpenHelp={() => setShowHelp(true)}
                    onNavigate={navigateTarget}
                  />
                </Suspense>
              </PanelErrorBoundary>
            )}

            {workspace === "research" && (
              <section id="signal-track-record" aria-label="Signal Backtesting & Quantitative Evidence">
                <header className="ws-head">
                  <div>
                    <span className="section-eyebrow">EVIDENCE</span>
                    <h1 className="ws-title">Do the signals <em>actually work?</em></h1>
                    <p className="ws-sub">
                      We test our own technical labels against past prices and publish the result, even when it is unflattering.
                    </p>
                  </div>
                </header>

                <p className="signal-disclaimer" style={{ marginBottom: 14 }}>
                  In our current backtest, these technical labels have not shown a reliable trading edge. Treat them as a way to read price action, not as a forecast.
                </p>

                <div className="res-grid">
                  <PanelErrorBoundary title="Signal track record">
                    <Suspense
                      fallback={
                        <section className="panel" aria-busy="true">
                          <h2 className="panel-title">Signal track record</h2>
                          <p className="muted small">Loading track record…</p>
                        </section>
                      }
                    >
                      <TrackRecordPanel data={backtest} error={btError} />
                    </Suspense>
                  </PanelErrorBoundary>

                  <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
                    <section className="res-card">
                      <h2>Execution &amp; Cost Model</h2>
                      <p className="muted small" style={{ margin: 0 }}>
                        Walk-forward evaluation rules enforced by Caveat Emptor&apos;s analytics engine:
                      </p>
                      <ul className="res-list">
                        <li>
                          <strong>No look-ahead bias:</strong> Buy/Sell rules evaluate on completed daily close bars (excluding incomplete live session candles) and enter at the next eligible session open.
                        </li>
                        <li>
                          <strong>Indian delivery transaction costs:</strong> Incorporates configurable brokerage, STT, NSE exchange charges, SEBI fees, 18% GST on charges, stamp duty, and slippage.
                        </li>
                        <li>
                          <strong>Gaps &amp; liquidity constraints:</strong> Missing execution prices or halted bars are skipped explicitly rather than forward-filled.
                        </li>
                      </ul>
                    </section>

                    <SectorBars
                      items={stats.sectors}
                      activeGroup={group}
                      onPick={(g) => drillSector(g, "screener")}
                    />

                    <MoverList title="Session Leaders" rows={stats.gainers} empty="Waiting for live quotes." onPick={open} />
                  </div>
                </div>
              </section>
            )}

            {workspace === "portfolio" && (
              <section id="portfolio" aria-label="Paper Portfolio & Risk Simulation">
                <PanelErrorBoundary title="Paper Portfolio">
                  <Suspense
                    fallback={
                      <div className="panel" role="status" aria-busy="true">
                        <p className="muted">Loading portfolio workspace…</p>
                      </div>
                    }
                  >
                    <PortfolioModal
                      inline
                      summary={summary}
                      history={history}
                      stocks={stocks}
                      quotes={quotes}
                      analytics={analytics}
                      signals={signals}
                      journal={journal}
                      histStats={histStats}
                      onTrade={applyTrade}
                      onExport={exportBackup}
                      onImport={importBackup}
                      onClose={() => navigateWorkspace("overview")}
                      onOpen={(symbol) => openWorkbench(symbol)}
                    />
                  </Suspense>
                </PanelErrorBoundary>
              </section>
            )}

            {workspace === "about" && (
              <PanelErrorBoundary title="Data Health & Settings">
                <Suspense fallback={<div className="panel" role="status" aria-busy="true"><p className="muted">Loading system diagnostics…</p></div>}>
                  <SystemHealthView
                    feed={feed}
                    status={status}
                    priced={stats.priced}
                    total={trackedCount}
                    withHistory={stats.withHistory}
                    missing={feed.missing}
                    stale={feed.stale}
                    theme={theme}
                    onSetTheme={setTheme}
                    colorBlind={colorBlind}
                    onToggleColorBlind={() => setColorBlind((prev) => !prev)}
                    onOpenHelp={() => setShowHelp(true)}
                    onNavigate={navigateTarget}
                  />
                </Suspense>
              </PanelErrorBoundary>
            )}

            {workspace === "ipo" && FEATURE_IPO && (
              <PanelErrorBoundary title="IPO Centre">
                <Suspense fallback={<div className="panel" role="status" aria-busy="true"><p className="muted">Loading IPO Centre…</p></div>}>
                  <IpoCentre />
                </Suspense>
              </PanelErrorBoundary>
            )}
            </div>

            <div className="t-footer">
              <DisclaimerFooter onNavigate={navigateTarget} />
            </div>
          </main>
        </div>
      </div>

      <MobileBottomBar view={workspace} onOpenWatchlist={() => setWatchlistOpen(true)} />

      <WatchlistDrawer
        open={watchlistOpen}
        onClose={() => setWatchlistOpen(false)}
        watchRows={watchRows}
        analytics={analytics}
        selectedSymbol={workspace === "workbench" ? workbenchSymbol : selected}
        onSelectStock={(sym) => openWorkbench(sym)}
        onToggleStar={toggleWatch}
      />

      <CommandPalette
        open={paletteOpen}
        rows={rows}
        onClose={() => setPaletteOpen(false)}
        onSelectStock={open}
        onWorkbenchStock={openWorkbench}
        onNavigate={navigateWorkspace}
        onOpenPortfolio={() => {
              setShowPortfolio(false);
              navigateWorkspace("portfolio");
            }}
        onToggleTheme={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
        onLookupSymbol={(sym) => {
          void doLookup(sym);
        }}
        onOpenFriendshipNote={(returnFocusTo) => {
          setFriendshipReturnFocus(returnFocusTo);
          setFriendshipOpen(true);
        }}
      />

      <FriendshipNoteModal
        open={friendshipOpen}
        onClose={() => setFriendshipOpen(false)}
        returnFocusTo={friendshipReturnFocus}
      />

      {selectedRow && (
        <PanelErrorBoundary title="Stock Details" onRetry={() => setSelected(null)}>
          <StockDrawer
            key={selectedRow.stock.symbol}
            stock={selectedRow.stock}
            quote={selectedRow.quote}
            ana={analytics[selectedRow.stock.symbol]}
            signal={selectedRow.signal}
            row={holdingBySym.get(selectedRow.stock.symbol)}
            starred={watchSet.has(selectedRow.stock.symbol)}
            feed={feed}
            index={selectedIndex < 0 ? 0 : selectedIndex}
            count={visible.length}
            riskBudget={riskBudget}
            setRiskBudget={setRiskBudget}
            onClose={() => setSelected(null)}
            onStep={stepSelected}
            onStar={toggleWatch}
            onEnsureHistory={ensureStockHistory}
            onOpenWorkbench={openWorkbench}
            sectorAvgPct={stats.sectors.find((s) => s.name === groupOf(selectedRow.stock))?.avg ?? null}
            onPortfolio={() => {
              setSelected(null);
              navigateWorkspace("portfolio");
            }}
          />
        </PanelErrorBoundary>
      )}

      {showPortfolio && workspace !== "portfolio" && (
        <PanelErrorBoundary title="Paper Portfolio" onRetry={() => setShowPortfolio(false)}>
          <Suspense
            fallback={
              <div className="modal-backdrop" role="status" aria-busy="true">
                <div className="modal">
                  <p className="muted">Loading portfolio manager…</p>
                </div>
              </div>
            }
          >
            <PortfolioModal
              summary={summary}
              history={history}
              stocks={stocks}
              quotes={quotes}
              analytics={analytics}
              signals={signals}
              journal={journal}
              histStats={histStats}
              onTrade={applyTrade}
              onExport={exportBackup}
              onImport={importBackup}
              onClose={() => setShowPortfolio(false)}
              onOpen={(symbol) => {
                setShowPortfolio(false);
                openWorkbench(symbol);
              }}
            />
          </Suspense>
        </PanelErrorBoundary>
      )}

      {showHelp && <KeyboardHelpDialog onClose={() => setShowHelp(false)} />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CaveatEmptorApp />
    </ErrorBoundary>
  );
}
