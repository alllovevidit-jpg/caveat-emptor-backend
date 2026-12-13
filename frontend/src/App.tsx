import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AboutSection, DisclaimerFooter } from "./components/AboutSection";
import { AlertBanner, LookupDock } from "./components/AlertBanner";
import { BrandLogo } from "./components/BrandPrimitives";
import { HeaderBar } from "./components/HeaderBar";
import {
  ActiveList,
  DataHealthPanel,
  MoverList,
  SectorBars,
} from "./components/InsightsSection";
import { MarketPulse } from "./components/MarketPulse";
import { MarketRibbon } from "./components/MarketRibbon";
import { StockTable, Tile } from "./components/StockCards";
import { StockHeatmap } from "./components/StockHeatmap";
import { StockDrawer } from "./components/StockDrawer";

const PortfolioModal = lazy(() => import("./components/PortfolioModal").then((m) => ({ default: m.PortfolioModal })));
const TrackRecordPanel = lazy(() => import("./components/TrackRecordPanel").then((m) => ({ default: m.TrackRecordPanel })));
import { GROUP_ORDER, groupOf, ULTIMATE_INDIAN_MARKET_UNIVERSE } from "./data/universe";
import { IS_LOCAL_HOST, lookupSymbol, useBacktest, useMarketSocket } from "./hooks/useMarketSocket";
import { useDialogFocus, usePersistentState, useScrollReveal } from "./hooks/useMotion";
import { dirClass, dirOf, fmtCurrency, fmtDirPct, fmtNum, fmtPct, istDate, istTimestamp, tickerOf } from "./lib/format";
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
  CustomStock,
  Group,
  HistoryPoint,
  Holding,
  JournalEntry,
  Row,
  Signal,
  SignalFilter,
  SortKey,
  Stock,
  ViewMode,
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

function KeyboardHelpDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(dialogRef, true);

  const shortcuts: Array<[string, string]> = [
    ["/ or Ctrl/⌘ + K", "Focus stock search combobox"],
    ["1 / 2 / 3", "Switch between Cards, Table, and Heatmap views"],
    ["↑ / ↓ & Enter", "Navigate and open table rows or search results"],
    ["← / →", "Step to previous or next stock when drawer is open"],
    ["S", "Toggle watchlist star on focused table row or open drawer"],
    ["Esc", "Close active drawer, dialog, or clear search focus"],
    ["?", "Open this keyboard shortcuts guide"],
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal modal-help"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kbd-help-title"
      >
        <div className="modal-head">
          <div>
            <h2 id="kbd-help-title">Keyboard shortcuts</h2>
            <div className="muted small">Navigate SignalDesk without a mouse.</div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close keyboard shortcuts">
            ✕
          </button>
        </div>
        <ul className="kbd-list">
          {shortcuts.map(([key, desc]) => (
            <li key={key}>
              <kbd>{key}</kbd>
              <span>{desc}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function SignalDeskApp() {
  const [custom, setCustom] = usePersistentState<CustomStock[]>(LS_CUSTOM, []);
  const customKeys = useMemo(() => custom.map((c) => c.symbol), [custom]);
  const { quotes, analytics, universe, status, waking, feed, ingestExternal, track, retry } = useMarketSocket(customKeys);
  const { data: backtest, error: btError } = useBacktest();

  const [holdings, setHoldings] = usePersistentState<Holding[]>(LS_HOLDINGS, []);
  const [history, setHistory] = usePersistentState<HistoryPoint[]>(LS_HISTORY, []);
  const [journal, setJournal] = usePersistentState<JournalEntry[]>(LS_JOURNAL, []);
  const [watch, setWatch] = usePersistentState<string[]>(LS_WATCH, STARTER_WATCH);
  const [view, setView] = usePersistentState<ViewMode>(LS_VIEW, "board");
  const [riskBudget, setRiskBudget] = usePersistentState<number>(LS_RISK, DEFAULT_RISK_BUDGET);
  const [colorBlind, setColorBlind] = usePersistentState<boolean>(LS_COLOR_BLIND, false);

  useEffect(() => {
    document.documentElement.dataset.cb = colorBlind ? "true" : "false";
  }, [colorBlind]);

  const [tab, setTab] = useState<SignalFilter>("all");
  const [group, setGroup] = useState<string>("All");
  const [sort, setSort] = useState<SortKey>("default");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [showPortfolio, setShowPortfolio] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [waitElapsedSec, setWaitElapsedSec] = useState(0);
  const [hasHadData, setHasHadData] = useState(false);
  const [loadAnnouncement, setLoadAnnouncement] = useState("");
  const [activeChapter, setActiveChapter] = useState<"overview" | "market" | "evidence" | "about">("overview");
  const headerHeightRef = useRef<number>(96);

  const [lookupInput, setLookupInput] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useScrollReveal();

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const ribbonEl = document.querySelector<HTMLElement>(".ribbon");
    const topbarEl = document.querySelector<HTMLElement>(".topbar");
    const dockEl = document.querySelector<HTMLElement>(".dock");
    const syncHeaderHeights = () => {
      const ribbonH = ribbonEl ? Math.round(ribbonEl.getBoundingClientRect().height) : 0;
      const topbarH = topbarEl ? Math.round(topbarEl.getBoundingClientRect().height) : 0;
      const dockH = dockEl ? Math.round(dockEl.getBoundingClientRect().height) : 76;
      const totalH = ribbonH + topbarH;
      headerHeightRef.current = totalH || 96;
      root.style.setProperty("--ribbon-h", `${ribbonH}px`);
      root.style.setProperty("--header-h", `${totalH}px`);
      root.style.setProperty("--dock-h", `${dockH}px`);
    };
    syncHeaderHeights();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(syncHeaderHeights);
    if (ribbonEl) ro.observe(ribbonEl);
    if (topbarEl) ro.observe(topbarEl);
    if (dockEl) ro.observe(dockEl);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let raf = 0;
    const updateScroll = () => {
      raf = 0;
      const sections: Array<["overview" | "market" | "evidence" | "about", string]> = [
        ["about", "about"],
        ["evidence", "signal-track-record"],
        ["market", "market-board"],
        ["overview", "market-overview"],
      ];
      const probe = headerHeightRef.current + 44;
      let next: "overview" | "market" | "evidence" | "about" = "overview";
      for (const [chapter, id] of sections) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= probe) {
          next = chapter;
          break;
        }
      }
      setActiveChapter((prev) => (prev === next ? prev : next));
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(updateScroll);
    };
    updateScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  const navigateToSection = useCallback((e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const target = document.getElementById(id);
    if (!target) return;
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, []);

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

  const signals = useMemo(() => {
    const out: Record<string, Signal | null> = {};
    for (const st of stocks) out[st.symbol] = computeSignal(quotes[st.symbol], analytics[st.symbol]);
    return out;
  }, [stocks, quotes, analytics]);

  const rows: Row[] = useMemo(
    () =>
      stocks.map((stock) => {
        const quote = quotes[stock.symbol];
        return {
          stock,
          quote,
          price: quote?.ltp ?? 0,
          pct: quote?.changePct ?? 0,
          signal: signals[stock.symbol],
        };
      }),
    [stocks, quotes, signals]
  );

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
      app: "signaldesk",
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

  const doLookup = useCallback(async () => {
    const clean = lookupInput.trim().toUpperCase().replace(/\.NS$/, "");
    if (!clean || lookupBusy) return;
    setLookupBusy(true);
    setLookupMsg(null);
    try {
      const res = await lookupSymbol(clean);
      ingestExternal(res);
      setCustom((c) => (c.some((x) => x.symbol === res.key) ? c : [{ symbol: res.key, name: res.name }, ...c]));
      track([res.key]);
      setLookupInput("");
      setSelected(res.key);
      setLookupMsg({ tone: "ok", text: `Added ${res.name} (${tickerOf(res.key)})` });
    } catch (e) {
      setLookupMsg({ tone: "bad", text: e instanceof Error ? e.message : "Lookup failed." });
    } finally {
      setLookupBusy(false);
    }
  }, [lookupInput, lookupBusy, ingestExternal, setCustom, track]);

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
    const gMap = new Map<string, number[]>(GROUP_ORDER.map((g) => [g, []]));

    for (const r of rows) {
      if (analytics[r.stock.symbol]?.hist.length) withHistory++;
      if (!r.quote) continue;
      sum += r.pct;
      if (r.pct > 0.05) advances++;
      else if (r.pct < -0.05) declines++;
      else unchanged++;
      if (r.signal) {
        if (!r.signal.partial) scored++;
        if (isBuy(r.signal.verdict)) growth++;
        if (isSell(r.signal.verdict)) sells++;
      }
      const g = groupOf(r.stock);
      if (!gMap.has(g)) gMap.set(g, []);
      gMap.get(g)!.push(r.pct);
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
      .map(([name, arr]) => ({ name, avg: average(arr), count: arr.length }))
      .filter((s) => s.count > 0 && s.name !== "Custom")
      .sort((a, b) => (b.avg ?? -99) - (a.avg ?? -99));

    return {
      advances,
      declines,
      unchanged,
      priced,
      withHistory,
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
  }, [rows, tab, group, sort, query, watchSet]);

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

  const stepSelected = useCallback(
    (delta: number) => {
      if (visible.length === 0) return;
      const i = selectedIndex < 0 ? 0 : (selectedIndex + delta + visible.length) % visible.length;
      setSelected(visible[i].stock.symbol);
    },
    [visible, selectedIndex]
  );

  const open = useCallback((symbol: string) => setSelected(symbol), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (e.key === "Escape") {
        if (showHelp) setShowHelp(false);
        else if (showPortfolio) setShowPortfolio(false);
        else if (selected) setSelected(null);
        else if (document.activeElement === searchRef.current) searchRef.current?.blur();
        return;
      }
      if (showHelp || showPortfolio) return;
      if (e.key === "?" && !typing) {
        e.preventDefault();
        setShowHelp(true);
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (!selected && !typing) {
        if (e.key === "1") setView("board");
        else if (e.key === "2") setView("list");
        else if (e.key === "3") setView("heatmap");
      } else if (selected && !typing) {
        if (e.key === "ArrowLeft") stepSelected(-1);
        if (e.key === "ArrowRight") stepSelected(1);
        if (e.key === "s" || e.key === "S") toggleWatch(selected);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, showHelp, showPortfolio, stepSelected, setView, toggleWatch]);

  const trackedCount = feed.universeCount > 0 ? feed.universeCount : baseUniverse.length;
  const lastGoodTs = feed.lastQuoteAt || feed.updatedAt;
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
  const filtersActive = tab !== "all" || group !== "All" || sort !== "default" || query.trim() !== "";
  const modalActive = Boolean(selectedRow || showPortfolio || showHelp);

  return (
    <div className="app">
      <div className="app-shell" inert={modalActive || undefined}>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <div className="scroll-progress-track" aria-hidden="true">
          <div className="scroll-progress-bar" />
        </div>

        <MarketRibbon quotes={quotes} status={status} waking={waking} feed={feed} now={now} />

        <HeaderBar
          searchRef={searchRef}
          query={query}
          setQuery={setQuery}
          rows={rows}
          onPickStock={open}
          activeChapter={activeChapter}
          navigateToSection={navigateToSection}
          holdingsCount={holdings.length}
          onOpenPortfolio={() => setShowPortfolio(true)}
          onOpenHelp={() => setShowHelp(true)}
          colorBlind={colorBlind}
          onToggleColorBlind={() => setColorBlind((prev) => !prev)}
        />

      {status === "offline" && hasHadData && (
        <div className="notice notice-warn" role="status">
          <span className="status-icon" aria-hidden="true">⚠</span>
          <span>
            Reconnecting… Showing last good values{lastGoodTs > 0 ? ` as of ${istTimestamp(lastGoodTs)} IST` : ""}.
          </span>
          <button type="button" className="alert-btn" onClick={retry}>
            Retry
          </button>
        </div>
      )}

      {status === "offline" && !hasHadData && waitElapsedSec >= 1 && (
        <div className="notice" role="status">
          <span className="status-icon" aria-hidden="true">⊗</span>
          <span>
            Unable to reach the market data server.{" "}
            {IS_LOCAL_HOST ? "Start local backend with: uvicorn app.live_main:app --port 8000." : "Retrying automatically…"}
          </span>
          <button type="button" className="alert-btn" onClick={retry}>
            Retry
          </button>
        </div>
      )}

      {feed.lastPollError && feed.pollFailing && (
        <div className="notice notice-warn" role="status">
          <span className="status-icon" aria-hidden="true">⚠</span>
          <span>
            Warning: Latest refresh failed ({feed.lastPollError}); retaining last valid quotes marked stale until the feed recovers.
          </span>
        </div>
      )}

      {feed.source === "none" && status === "live" && (
        <div className="notice" role="status">
          <span className="status-icon" aria-hidden="true">⚠</span>
          <span>
            Connected to the backend, but no market data provider returned prices yet. Check backend logs or provider rate limits.
          </span>
        </div>
      )}

      <main id="main-content" tabIndex={-1}>
        <AlertBanner
          flagged={flaggedSell}
          held={heldSell}
          onOpen={open}
          onShow={() => {
            setTab("sell");
            setGroup("All");
          }}
        />

        <MarketPulse
          advances={stats.advances}
          declines={stats.declines}
          unchanged={stats.unchanged}
          avg={stats.avg}
          total={trackedCount}
          growth={stats.growth}
          sells={stats.sells}
          scored={stats.scored}
          evidence={evidence}
          feed={feed}
          onNavigateMarket={navigateToSection}
        />

        <div className="shell">
        <div className="workspace-grid" id="market-board">
          <aside className="rail" aria-label="Tracked stocks">
            <div className="rail-head">
              <div>
                <span className="rail-title">Watch &amp; Board</span>
                <span className="muted small"> · {visible.length}</span>
              </div>
              <div className="rail-filters">
                <button className={`rchip ${tab === "all" ? "rchip-on" : ""}`} onClick={() => setTab("all")}>
                  All
                </button>
                <button className={`rchip ${tab === "watch" ? "rchip-on" : ""}`} onClick={() => setTab("watch")}>
                  Watchlist
                </button>
                <button className={`rchip ${tab === "growth" ? "rchip-on" : ""}`} onClick={() => setTab("growth")}>
                  Buy setups
                </button>
              </div>
            </div>
            <div className="rail-list">
              {visible.slice(0, 80).map((r) => {
                const isSel = selected === r.stock.symbol;
                const d = dirOf(r.pct);
                return (
                  <button
                    key={r.stock.symbol}
                    className={`rail-item ${isSel ? "rail-item-on" : ""}`}
                    onClick={() => open(r.stock.symbol)}
                  >
                    <span className="rail-id">
                      <span className="rail-sym">{tickerOf(r.stock.symbol)}</span>
                      <span className="rail-name">{r.stock.name}</span>
                    </span>
                    <span className="rail-q">
                      <span className="rail-p">{r.quote ? fmtCurrency(r.price) : "—"}</span>
                      <span className={r.quote ? dirClass(d) : "muted small"}>
                        {r.quote ? fmtDirPct(r.pct) : "—"}
                      </span>
                    </span>
                  </button>
                );
              })}
              {visible.length === 0 && (
                <div className="muted small" style={{ padding: "12px 10px" }}>
                  No stocks match this filter.
                </div>
              )}
            </div>
          </aside>

          <section className="center" aria-label="Stock screener" aria-busy={stats.priced === 0}>
            <h2 className="sr-only">Stock screener</h2>
            <div className="sr-only" aria-live="polite">
              {loadAnnouncement}
            </div>
            <div className="controls reveal">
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
                  Buy setups ({stats.growth})
                </button>
                <button
                  role="tab"
                  aria-selected={tab === "sell"}
                  className={tab === "sell" ? "tab-on" : ""}
                  onClick={() => setTab("sell")}
                >
                  Sell alerts ({stats.sells})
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
                    <option value="price">Price: high to low</option>
                    <option value="name">Name A–Z</option>
                  </select>
                </label>
                <div className="seg" role="group" aria-label="View">
                  <button type="button" className={view === "board" ? "seg-on" : ""} aria-pressed={view === "board"} onClick={() => setView("board")}>
                    Cards
                  </button>
                  <button type="button" className={view === "list" ? "seg-on" : ""} aria-pressed={view === "list"} onClick={() => setView("list")}>
                    Table
                  </button>
                  <button type="button" className={view === "heatmap" ? "seg-on" : ""} aria-pressed={view === "heatmap"} onClick={() => setView("heatmap")}>
                    Heatmap
                  </button>
                </div>
              </div>
            </div>

            <div className="chips" role="group" aria-label="Sector">
              {groupChoices.map((g) => (
                <button
                  key={g}
                  className={`chip ${group === g ? "chip-on" : ""}`}
                  onClick={() => setGroup(g)}
                >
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
                    setQuery("");
                  }}
                >
                  Reset filters
                </button>
              )}
            </div>

            {custom.length > 0 && (
              <div className="custom-row">
                <span className="muted small">Added on demand:</span>
                {custom.map((c) => (
                  <span key={c.symbol} className="custom-chip">
                    <button onClick={() => open(c.symbol)}>{tickerOf(c.symbol)}</button>
                    <button
                      aria-label={`Remove ${c.name}`}
                      onClick={() => removeCustom(c.symbol)}
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            )}

            <p className="signal-disclaimer">
              Educational research tool only — not investment advice or a broker; quotes may be delayed.
            </p>

            {isColdStartWaking ? (
              <div className="cold-start-card" role="status" aria-busy="true">
                <p className="cold-start-title">Waking the data server. The first load can take up to a minute.</p>
                <p className="muted small num">Elapsed: {waitElapsedSec}s</p>
                {IS_LOCAL_HOST && (
                  <p className="muted small">Local dev hint: uvicorn app.live_main:app --port 8000</p>
                )}
                {waitElapsedSec >= 60 && (
                  <button type="button" className="btn btn-accent" onClick={retry}>
                    Retry
                  </button>
                )}
              </div>
            ) : visible.length === 0 ? (
              <div className="empty">
                No stocks match {query.trim() ? `'${query.trim()}'` : "the current filters"}.{" "}
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setTab("all");
                    setGroup("All");
                    setQuery("");
                  }}
                >
                  Clear filters
                </button>
              </div>
            ) : view === "heatmap" ? (
              <StockHeatmap rows={visible} selected={selected} onOpen={open} />
            ) : (
              groups.map((grp) => (
                <section key={grp.name ?? "flat"} className="section">
                  {grp.name && (
                    <header className="section-head">
                      <h2>{grp.name}</h2>
                      <span className="muted small num">{fmtNum(grp.rows.length)}</span>
                      {grp.avg !== null && (
                        <span className={`section-avg ${dirClass(dirOf(grp.avg))}`}>
                          {fmtDirPct(grp.avg)}
                        </span>
                      )}
                    </header>
                  )}

                  {view === "board" ? (
                    <div className="grid">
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
                            nowMs={now}
                            active={selected === r.stock.symbol}
                            onOpen={open}
                            onStar={toggleWatch}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <StockTable
                      rows={grp.rows}
                      missingSet={missingSet}
                      watchSet={watchSet}
                      heldSet={heldSet}
                      feed={feed}
                      nowMs={now}
                      selected={selected}
                      sort={sort}
                      onSort={setSort}
                      onOpen={open}
                      onStar={toggleWatch}
                    />
                  )}
                </section>
              ))
            )}
          </section>
        </div>

        <aside className="side" id="market-insights" aria-label="Market overview and methodology">
          <MoverList title="Top gainers" rows={stats.gainers} empty="Waiting for gainer prices." onPick={open} />
          <MoverList title="Top losers" rows={stats.losers} empty="Waiting for loser prices." onPick={open} />
          <SectorBars
            items={stats.sectors}
            activeGroup={group}
            onPick={(g) => setGroup((cur) => (cur === g ? "All" : g))}
          />
          <ActiveList rows={stats.active} onPick={open} />
          <Suspense fallback={<section className="panel" aria-busy="true"><h2 className="panel-title">Signal track record</h2><p className="muted small">Loading track record…</p></section>}>
            <TrackRecordPanel data={backtest} error={btError} />
          </Suspense>
          <DataHealthPanel
            feed={feed}
            nowMs={now}
            status={status}
            priced={stats.priced}
            total={trackedCount}
            withHistory={stats.withHistory}
            missing={feed.missing}
            stale={feed.stale}
          />
        </aside>
      </div>

      <AboutSection />
      </main>
      <DisclaimerFooter />

        <LookupDock
          value={lookupInput}
          busy={lookupBusy}
          message={lookupMsg}
          onChange={setLookupInput}
          onSubmit={doLookup}
        />
      </div>

      {selectedRow && (
        <StockDrawer
          stock={selectedRow.stock}
          quote={selectedRow.quote}
          ana={analytics[selectedRow.stock.symbol]}
          signal={selectedRow.signal}
          row={holdingBySym.get(selectedRow.stock.symbol)}
          starred={watchSet.has(selectedRow.stock.symbol)}
          feed={feed}
          nowMs={now}
          index={selectedIndex < 0 ? 0 : selectedIndex}
          count={visible.length}
          riskBudget={riskBudget}
          setRiskBudget={setRiskBudget}
          onClose={() => setSelected(null)}
          onStep={stepSelected}
          onStar={toggleWatch}
          onPortfolio={() => {
            setSelected(null);
            setShowPortfolio(true);
          }}
        />
      )}

      {showPortfolio && (
        <Suspense fallback={<div className="modal-backdrop" role="status" aria-busy="true"><div className="modal"><p className="muted">Loading portfolio manager…</p></div></div>}>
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
              open(symbol);
            }}
          />
        </Suspense>
      )}

      {showHelp && <KeyboardHelpDialog onClose={() => setShowHelp(false)} />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SignalDeskApp />
    </ErrorBoundary>
  );
}
