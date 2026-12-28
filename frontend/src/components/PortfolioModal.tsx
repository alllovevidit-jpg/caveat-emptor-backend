import { useEffect, useMemo, useRef, useState } from "react";
import { useDialogFocus } from "../hooks/useMotion";
import { PortfolioAuthBanner, PortfolioHealthXRay } from "./PortfolioXRay";
import {
  dirClass,
  dirOf,
  fmtCurrency,
  fmtDirCurrency,
  fmtDirPct,
  fmtNum,
  tickerOf,
} from "../lib/format";
import { triggerHaptic } from "../lib/haptics";
import {
  CAPITAL_PRESETS,
  STRATEGY_TAGS,
  buildTradebookCsv,
  computeIndianCharges,
  computeTradePerformance,
  downloadCsvFile,
  loadPaperMeta,
  savePaperMeta,
  tradeMetaKey,
  type OrderType,
  type PaperMetaStore,
  type PendingOrder,
  type ProductType,
  type StrategyTag,
} from "../lib/paperEngine";
import { computePortfolioExposure } from "../lib/portfolioExposure";
import {
  computeMaxDrawdown,
  computeSharpeRatio,
  evaluateEntry,
  exitAdvice,
  portfolioBeta,
  protectionStatus,
} from "../lib/quant";
import type {
  Analytics,
  HistStats,
  HistoryPoint,
  JournalEntry,
  PortfolioSummary,
  Quote,
  Signal,
  Stock,
} from "../types/market";
import { VerdictChip } from "./BrandPrimitives";
import "./portfolio-pro.css";

type WorkspaceTab = "holdings" | "trade" | "analytics" | "journal";
type JournalFilter = "all" | "buy" | "sell";
type HoldingSort = "value" | "pnl" | "pnlPct" | "symbol";

const SAMPLE_TICKERS = ["RELIANCE", "HDFCBANK", "TCS", "INFY"];
const CHECKLIST_ITEMS = ["With trend", "SL defined", "R:R ≥ 1.5", "No FOMO"] as const;
const DONUT_COLORS = ["#2dd4ff", "#3ddc97", "#e5c158", "#7c5cff", "#ff7b93", "#60a5fa", "#fb923c"];

function AllocationDonut({
  sectors,
  totalValue,
  zen,
}: {
  sectors: { sector: string; weightPct: number; value: number; count: number }[];
  totalValue: number;
  zen: boolean;
}) {
  const [active, setActive] = useState<number | null>(null);
  const top = sectors.slice(0, 6);
  const r = 60;
  const c = 2 * Math.PI * r;

  let offset = 0;
  const slices = top.map((s, i) => {
    const len = (Math.max(0.5, s.weightPct) / 100) * c;
    const seg = { ...s, len, offset, color: DONUT_COLORS[i % DONUT_COLORS.length] };
    offset += len;
    return seg;
  });

  const focused = active !== null ? slices[active] : null;

  return (
    <div className="pfp-donut-wrap">
      <svg className="pfp-donut-svg" viewBox="0 0 164 164" aria-label="Sector allocation donut chart">
        <circle cx="82" cy="82" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="18" />
        {slices.map((s, i) => (
          <circle
            key={s.sector}
            cx="82"
            cy="82"
            r={r}
            fill="none"
            stroke={s.color}
            strokeWidth={active === i ? 22 : 18}
            strokeDasharray={`${s.len} ${c - s.len}`}
            strokeDashoffset={-s.offset}
            transform="rotate(-90 82 82)"
            opacity={active === null || active === i ? 1 : 0.32}
            className="pfp-donut-seg"
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            onClick={() => setActive(active === i ? null : i)}
          />
        ))}
        <text x="82" y="76" textAnchor="middle" fill="#8fa3ba" fontSize="10" fontFamily="ui-monospace, monospace">
          {focused ? focused.sector.slice(0, 12) : "TOTAL"}
        </text>
        <text
          x="82"
          y="96"
          textAnchor="middle"
          fill="#f2f6fb"
          fontSize="14"
          fontWeight="700"
          fontFamily="Sora, system-ui, sans-serif"
          className={zen ? "pfp-maskable" : undefined}
        >
          {focused ? `${focused.weightPct.toFixed(1)}%` : fmtCurrency(totalValue)}
        </text>
      </svg>

      <div className="pfp-donut-legend">
        {slices.map((s, i) => (
          <div
            key={s.sector}
            className={`pfp-donut-row ${active === i ? "is-active" : ""}`}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            onClick={() => setActive(active === i ? null : i)}
          >
            <span className="pfp-donut-swatch" style={{ background: s.color }} />
            <span className="pfp-donut-label">{s.sector} ({s.count})</span>
            <span className="pfp-donut-pct">{s.weightPct.toFixed(1)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PnlCalendarHeatmap({ journal }: { journal: JournalEntry[] }) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const monthLabel = now.toLocaleString("en-IN", { month: "long", year: "numeric" });
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const daily = useMemo(() => {
    const map: Record<number, { pnl: number; count: number }> = {};
    for (const j of journal) {
      const d = new Date(j.t);
      if (d.getFullYear() === year && d.getMonth() === month) {
        const day = d.getDate();
        if (!map[day]) map[day] = { pnl: 0, count: 0 };
        map[day].count += 1;
        if (typeof j.realized === "number") map[day].pnl += j.realized;
      }
    }
    return map;
  }, [journal, year, month]);

  const cells: Array<{ day: number | null; pnl: number; count: number }> = [];
  for (let i = 0; i < firstDay; i++) cells.push({ day: null, pnl: 0, count: 0 });
  for (let d = 1; d <= daysInMonth; d++) {
    const info = daily[d] ?? { pnl: 0, count: 0 };
    cells.push({ day: d, pnl: info.pnl, count: info.count });
  }

  return (
    <div className="pfp-card">
      <div className="pfp-card-head">
        <h3>Daily P&amp;L Calendar</h3>
        <span>{monthLabel}</span>
      </div>
      <div className="pfp-cal-weekdays">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="pfp-cal-grid">
        {cells.map((c, idx) => {
          if (c.day === null) return <div key={`e-${idx}`} className="pfp-cal-cell is-empty" />;
          const cls =
            c.count === 0
              ? ""
              : c.pnl > 0
                ? "is-win"
                : c.pnl < 0
                  ? "is-loss"
                  : "is-flat";
          const compact =
            c.count === 0
              ? ""
              : c.pnl === 0
                ? `${c.count} tr`
                : `${c.pnl > 0 ? "+" : ""}${Math.round(c.pnl).toLocaleString("en-IN")}`;
          return (
            <div key={c.day} className={`pfp-cal-cell ${cls}`} title={c.count ? `${c.count} trade(s), P&L ₹${c.pnl.toFixed(0)}` : "No trades"}>
              <span className="pfp-cal-day">{c.day}</span>
              {compact && <span className="pfp-cal-pnl pfp-maskable">{compact}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface PortfolioModalProps {
  summary: PortfolioSummary;
  history: HistoryPoint[];
  stocks: Stock[];
  quotes: Record<string, Quote>;
  analytics: Record<string, Analytics>;
  signals: Record<string, Signal | null>;
  journal: JournalEntry[];
  histStats: HistStats | null;
  onTrade: (symbol: string, side: "buy" | "sell", qty: number, price: number) => void;
  onExport: () => void;
  onImport: (text: string) => string;
  onClose: () => void;
  onOpen: (symbol: string) => void;
  inline?: boolean;
}

function EquityCurveSvg({ history, invested }: { history: HistoryPoint[]; invested: number }) {
  if (history.length < 2) {
    return (
      <div className="muted small" style={{ padding: "28px 0", textAlign: "center" }}>
        Needs at least 2 daily snapshots to plot your portfolio curve.
      </div>
    );
  }
  const vals = history.map((h) => h.v);
  const min = Math.min(...vals, invested > 0 ? invested : vals[0]);
  const max = Math.max(...vals, invested > 0 ? invested : vals[0]);
  const span = Math.max(1, max - min);
  const w = 520;
  const h = 156;
  const padY = 14;

  const pts = history.map((pt, i) => {
    const x = (i / Math.max(1, history.length - 1)) * w;
    const y = h - padY - ((pt.v - min) / span) * (h - padY * 2);
    return [x, y] as const;
  });
  const line = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${w},${h} L0,${h} Z`;
  const lastVal = vals[vals.length - 1];
  const up = lastVal >= (invested > 0 ? invested : vals[0]);
  const stroke = up ? "var(--up, #3ddc97)" : "var(--down, #ff5d73)";

  return (
    <svg className="pfp-equity-svg" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-label="Portfolio equity curve">
      <defs>
        <linearGradient id="pfp-eq-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={up ? "#3ddc97" : "#ff5d73"} stopOpacity="0.28" />
          <stop offset="100%" stopColor={up ? "#3ddc97" : "#ff5d73"} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      {invested > 0 && (
        <line
          x1="0"
          x2={w}
          y1={h - padY - ((invested - min) / span) * (h - padY * 2)}
          y2={h - padY - ((invested - min) / span) * (h - padY * 2)}
          stroke="rgba(255,255,255,0.22)"
          strokeDasharray="4 5"
          strokeWidth="1"
        />
      )}
      <path d={area} fill="url(#pfp-eq-fill)" />
      <path d={line} fill="none" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PortfolioModal({
  summary,
  history,
  stocks,
  quotes,
  analytics,
  signals,
  journal,
  histStats,
  onTrade,
  onExport,
  onImport,
  onClose,
  onOpen,
  inline = false,
}: PortfolioModalProps) {
  const modalRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(modalRef, !inline);

  const [tab, setTab] = useState<WorkspaceTab>("holdings");
  const [meta, setMeta] = useState<PaperMetaStore>(() => loadPaperMeta());
  const [showCapEdit, setShowCapEdit] = useState(false);
  const [zen, setZen] = useState(false);

  // Holdings search, sort & inline SL/Target editor
  const [holdSearch, setHoldSearch] = useState("");
  const [holdSort, setHoldSort] = useState<HoldingSort>("value");
  const [riskPct, setRiskPct] = useState(1);
  const [checklist, setChecklist] = useState<string[]>([]);
  const [editingSym, setEditingSym] = useState<string | null>(null);
  const [editSl, setEditSl] = useState("");
  const [editTarget, setEditTarget] = useState("");
  const [editNote, setEditNote] = useState("");

  // Order ticket state
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [product, setProduct] = useState<ProductType>("CNC");
  const [orderType, setOrderType] = useState<OrderType>("MARKET");
  const [symbolInput, setSymbolInput] = useState("");
  const [showSuggest, setShowSuggest] = useState(false);
  const [qtyInput, setQtyInput] = useState("");
  const [priceInput, setPriceInput] = useState("");
  const [slInput, setSlInput] = useState("");
  const [targetInput, setTargetInput] = useState("");
  const [strategy, setStrategy] = useState<StrategyTag>("Swing");
  const [noteInput, setNoteInput] = useState("");

  // Journal state
  const [journalFilter, setJournalFilter] = useState<JournalFilter>("all");
  const [journalSearch, setJournalSearch] = useState("");

  // Feedback
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [importMsg, setImportMsg] = useState("");
  const [pendingBackup, setPendingBackup] = useState<{ name: string; text: string } | null>(null);
  const [notify, setNotify] = useState<string>(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission
  );

  // Persist meta updates cleanly
  const updateMeta = (updater: (prev: PaperMetaStore) => PaperMetaStore) => {
    setMeta((prev) => {
      const next = updater(prev);
      savePaperMeta(next);
      return next;
    });
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 3800);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (inline) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [inline]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const perf = useMemo(
    () => computeTradePerformance(journal, meta.tradesMeta),
    [journal, meta.tradesMeta]
  );

  const availableCash = Math.max(
    0,
    meta.startingCapital - summary.invested + perf.netRealized
  );
  const deployedPct =
    meta.startingCapital > 0
      ? Math.min(100, (summary.invested / meta.startingCapital) * 100)
      : 0;

  const sharpe = histStats?.sharpe ?? computeSharpeRatio(history);
  const mdd = histStats ? histStats.mdd : computeMaxDrawdown(history);
  const beta = portfolioBeta(summary.rows, analytics);

  // Resolve selected stock in order ticket
  const selectedStock = useMemo(() => {
    const raw = symbolInput.trim().toUpperCase().replace(/\.NS$/i, "");
    if (!raw) return null;
    return stocks.find((st) => tickerOf(st.symbol) === raw) ?? null;
  }, [symbolInput, stocks]);

  const selectedQuote = selectedStock ? quotes[selectedStock.symbol] : undefined;
  const selectedLtp = selectedQuote?.ltp ?? 0;

  const suggestions = useMemo(() => {
    const q = symbolInput.trim().toUpperCase();
    if (!q) return stocks.slice(0, 8);
    return stocks
      .filter(
        (st) =>
          tickerOf(st.symbol).includes(q) || st.name.toUpperCase().includes(q)
      )
      .slice(0, 8);
  }, [symbolInput, stocks]);

  const orderQty = Number(qtyInput);
  const orderPx = Number(priceInput) || selectedLtp;
  const liveCharges = useMemo(
    () => computeIndianCharges(side, orderQty > 0 ? orderQty : 0, orderPx > 0 ? orderPx : 0, product),
    [side, orderQty, orderPx, product]
  );

  const riskReward = useMemo(() => {
    const sl = Number(slInput);
    const tgt = Number(targetInput);
    if (!(orderPx > 0) || !(sl > 0) || !(tgt > 0)) return null;
    const risk = Math.abs(orderPx - sl);
    const reward = Math.abs(tgt - orderPx);
    if (risk <= 0) return null;
    const ratio = reward / risk;
    return { ratio, riskPerShare: risk, rewardPerShare: reward, totalRisk: risk * Math.max(0, orderQty || 0) };
  }, [orderPx, slInput, targetInput, orderQty]);

  const pickSymbol = (st: Stock) => {
    setSymbolInput(tickerOf(st.symbol));
    setShowSuggest(false);
    const q = quotes[st.symbol];
    if (q?.ltp && q.ltp > 0) {
      setPriceInput(q.ltp.toFixed(2));
    }
    setError("");
  };

  const applyCapitalPreset = (rupees: number) => {
    const px = orderPx;
    if (!(px > 0)) return setError("Select a stock with a price first.");
    const qty = Math.max(1, Math.floor(rupees / px));
    setQtyInput(String(qty));
    setError("");
    triggerHaptic("select");
  };

  const submitOrder = () => {
    if (!selectedStock) {
      return setError("Pick a valid NIFTY 500 symbol from the search suggestions.");
    }
    if (!(orderQty > 0) || !Number.isFinite(orderQty)) {
      return setError("Enter a valid quantity greater than zero.");
    }
    if (!(orderPx > 0) || !Number.isFinite(orderPx)) {
      return setError("Enter a valid execution price greater than zero.");
    }

    if (orderType === "LIMIT") {
      const pending: PendingOrder = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        symbol: selectedStock.symbol,
        side,
        qty: orderQty,
        limitPrice: orderPx,
        product,
        strategy,
        note: noteInput.trim() || undefined,
        stopLoss: Number(slInput) > 0 ? Number(slInput) : undefined,
        target: Number(targetInput) > 0 ? Number(targetInput) : undefined,
        createdAt: Date.now(),
      };
      updateMeta((prev) => ({
        ...prev,
        pendingOrders: [pending, ...prev.pendingOrders],
      }));
      setError("");
      setToast(`Placed pending LIMIT ${side.toUpperCase()} for ${orderQty} ${tickerOf(selectedStock.symbol)} @ ${fmtCurrency(orderPx)}.`);
      setTab("holdings");
      triggerHaptic("medium");
      return;
    }

    // Immediate Market execution
    const existing = summary.rows.find((r) => r.holding.symbol === selectedStock.symbol);
    if (side === "sell" && (!existing || existing.holding.qty < orderQty)) {
      return setError(`You only hold ${existing ? fmtNum(existing.holding.qty) : 0} shares of ${tickerOf(selectedStock.symbol)}.`);
    }

    const nowTs = Date.now();
    onTrade(selectedStock.symbol, side, orderQty, orderPx);

    updateMeta((prev) => {
      const nextHoldMeta = { ...prev.holdingsMeta };
      if (side === "buy") {
        const cur = nextHoldMeta[selectedStock.symbol];
        nextHoldMeta[selectedStock.symbol] = {
          product,
          strategy,
          note: noteInput.trim() || cur?.note,
          stopLoss: Number(slInput) > 0 ? Number(slInput) : cur?.stopLoss,
          target: Number(targetInput) > 0 ? Number(targetInput) : cur?.target,
        };
      }
      const nextTradesMeta = { ...prev.tradesMeta };
      nextTradesMeta[tradeMetaKey({ t: nowTs, symbol: selectedStock.symbol, side })] = {
        product,
        strategy,
        note: noteInput.trim() || undefined,
        charges: liveCharges.total,
      };
      return {
        ...prev,
        holdingsMeta: nextHoldMeta,
        tradesMeta: nextTradesMeta,
      };
    });

    setError("");
    setToast(
      `Executed ${side.toUpperCase()} ${fmtNum(orderQty)} ${tickerOf(selectedStock.symbol)} @ ${fmtCurrency(orderPx)} (est. charges ${fmtCurrency(liveCharges.total)}).`
    );
    setQtyInput("");
    setNoteInput("");
    setSlInput("");
    setTargetInput("");
    setTab("holdings");
    triggerHaptic("medium");
  };

  const executePendingOrder = (ord: PendingOrder) => {
    const px = ord.limitPrice;
    const ch = computeIndianCharges(ord.side, ord.qty, px, ord.product);
    onTrade(ord.symbol, ord.side, ord.qty, px);
    const nowTs = Date.now();
    updateMeta((prev) => ({
      ...prev,
      pendingOrders: prev.pendingOrders.filter((p) => p.id !== ord.id),
      holdingsMeta:
        ord.side === "buy"
          ? {
              ...prev.holdingsMeta,
              [ord.symbol]: {
                product: ord.product,
                strategy: ord.strategy,
                note: ord.note,
                stopLoss: ord.stopLoss,
                target: ord.target,
              },
            }
          : prev.holdingsMeta,
      tradesMeta: {
        ...prev.tradesMeta,
        [tradeMetaKey({ t: nowTs, symbol: ord.symbol, side: ord.side })]: {
          product: ord.product,
          strategy: ord.strategy,
          note: ord.note,
          charges: ch.total,
        },
      },
    }));
    setToast(`Filled limit ${ord.side.toUpperCase()} ${ord.qty} ${tickerOf(ord.symbol)} @ ${fmtCurrency(px)}.`);
    triggerHaptic("medium");
  };

  const loadSamplePortfolio = () => {
    let added = 0;
    const nextMetaHoldings = { ...meta.holdingsMeta };
    for (const tk of SAMPLE_TICKERS) {
      const st = stocks.find((s) => tickerOf(s.symbol) === tk);
      if (!st) continue;
      const ltp = quotes[st.symbol]?.ltp;
      if (!ltp || ltp <= 0) continue;
      const qty = Math.max(1, Math.floor(80_000 / ltp));
      onTrade(st.symbol, "buy", qty, Number((ltp * 0.985).toFixed(2)));
      nextMetaHoldings[st.symbol] = {
        product: "CNC",
        strategy: "Long-Term",
        stopLoss: Number((ltp * 0.93).toFixed(2)),
        target: Number((ltp * 1.12).toFixed(2)),
        note: "Sample core blue-chip allocation",
      };
      added += 1;
    }
    if (added > 0) {
      updateMeta((prev) => ({ ...prev, holdingsMeta: nextMetaHoldings }));
      setToast(`Loaded ${added} sample NIFTY 500 paper positions.`);
      triggerHaptic("medium");
    } else {
      setError("Live quotes are still loading — try again in a second.");
    }
  };

  const openQuickTicket = (symbol: string, nextSide: "buy" | "sell", ltp: number) => {
    setSide(nextSide);
    setSymbolInput(tickerOf(symbol));
    setPriceInput(ltp > 0 ? ltp.toFixed(2) : "");
    setQtyInput(nextSide === "sell" ? "1" : "10");
    setOrderType("MARKET");
    setError("");
    setTab("trade");
    triggerHaptic("select");
  };

  const saveHoldingEdit = (symbol: string) => {
    updateMeta((prev) => ({
      ...prev,
      holdingsMeta: {
        ...prev.holdingsMeta,
        [symbol]: {
          product: prev.holdingsMeta[symbol]?.product ?? "CNC",
          strategy: prev.holdingsMeta[symbol]?.strategy,
          stopLoss: Number(editSl) > 0 ? Number(editSl) : undefined,
          target: Number(editTarget) > 0 ? Number(editTarget) : undefined,
          note: editNote.trim() || undefined,
        },
      },
    }));
    setEditingSym(null);
    setToast(`Updated plan for ${tickerOf(symbol)}.`);
    triggerHaptic("select");
  };

  const filteredRows = useMemo(() => {
    const q = holdSearch.trim().toUpperCase();
    const list = !q
      ? [...summary.rows]
      : summary.rows.filter(
          (r) =>
            tickerOf(r.holding.symbol).includes(q) ||
            (r.stock?.name ?? "").toUpperCase().includes(q)
        );
    list.sort((a, b) => {
      if (holdSort === "pnl") return b.pnl - a.pnl;
      if (holdSort === "pnlPct") return b.pnlPct - a.pnlPct;
      if (holdSort === "symbol") return tickerOf(a.holding.symbol).localeCompare(tickerOf(b.holding.symbol));
      return b.holding.qty * b.ltp - a.holding.qty * a.ltp;
    });
    return list;
  }, [summary.rows, holdSearch, holdSort]);

  const strategyStats = useMemo(() => {
    const map: Record<string, { trades: number; wins: number; pnl: number }> = {};
    for (const j of journal) {
      if (j.side !== "sell" || typeof j.realized !== "number") continue;
      const tm = meta.tradesMeta[tradeMetaKey(j)];
      const tag = tm?.strategy ?? "Swing";
      if (!map[tag]) map[tag] = { trades: 0, wins: 0, pnl: 0 };
      map[tag].trades += 1;
      if (j.realized > 0) map[tag].wins += 1;
      map[tag].pnl += j.realized;
    }
    return Object.entries(map).map(([tag, st]) => ({
      tag,
      ...st,
      winRate: st.trades > 0 ? (st.wins / st.trades) * 100 : 0,
    }));
  }, [journal, meta.tradesMeta]);

  const autoSizeQty = () => {
    const sl = Number(slInput);
    if (!(orderPx > 0) || !(sl > 0) || Math.abs(orderPx - sl) <= 0) {
      return setError("Enter both an execution price and a Stop-Loss price to auto-size your position.");
    }
    const maxRiskRupees = (meta.startingCapital * riskPct) / 100;
    const perShareRisk = Math.abs(orderPx - sl);
    const qty = Math.max(1, Math.floor(maxRiskRupees / perShareRisk));
    setQtyInput(String(qty));
    setError("");
    setToast(`Auto-sized ${qty} shares to risk max ${riskPct}% (${fmtCurrency(maxRiskRupees)}).`);
    triggerHaptic("select");
  };

  const filteredJournal = useMemo(() => {
    const q = journalSearch.trim().toUpperCase();
    return [...journal]
      .reverse()
      .filter((j) => (journalFilter === "all" ? true : j.side === journalFilter))
      .filter((j) => (!q ? true : tickerOf(j.symbol).includes(q)));
  }, [journal, journalFilter, journalSearch]);

  const tabIndex = tab === "holdings" ? 0 : tab === "trade" ? 1 : tab === "analytics" ? 2 : 3;

  const content = (
    <div
      ref={modalRef}
      tabIndex={-1}
      className={inline ? "panel pfp-inline" : "modal pfp-modal"}
      onClick={inline ? undefined : (e) => e.stopPropagation()}
      role={inline ? undefined : "dialog"}
      aria-modal={inline ? undefined : "true"}
      aria-labelledby="portfolio-modal-title"
    >
      <div className={`pfp ${zen ? "is-zen" : ""}`}>
        {/* Header */}
        <header className="pfp-head">
          <div>
            <div className="pfp-title-row">
              {inline ? (
                <h1 id="portfolio-modal-title" className="pfp-title">Paper Portfolio</h1>
              ) : (
                <h2 id="portfolio-modal-title" className="pfp-title">Paper Portfolio</h2>
              )}
              <span className="pfp-badge">SIMULATED · NSE CHARGES</span>
            </div>
            <p className="pfp-sub">
              Practice NIFTY 500 trades with virtual capital, Zerodha-style STT/GST/DP charges, stop-loss plans, and a trade journal. Local-only.
            </p>
          </div>
          <div className="pfp-head-actions">
            <button
              type="button"
              className={`pfp-zen-btn ${zen ? "is-active" : ""}`}
              onClick={() => { setZen((z) => !z); triggerHaptic("select"); }}
              title="Toggle Zen privacy mode (masks rupee amounts)"
              aria-pressed={zen}
            >
              {zen ? "Show ₹" : "Zen Mode"}
            </button>
            <button
              type="button"
              className="pfp-cap-btn"
              onClick={() => setShowCapEdit((v) => !v)}
              title="Change starting virtual capital"
            >
              Capital: <span className="pfp-maskable">{fmtCurrency(meta.startingCapital)}</span>
            </button>
            {!inline && (
              <button type="button" className="pfp-close" onClick={onClose} aria-label="Close">
                ✕
              </button>
            )}
          </div>
        </header>

        {showCapEdit && (
          <div className="pfp-cap-editor">
            <span className="pfp-cap-label">Select virtual starting capital (stored in this browser):</span>
            <div className="pfp-cap-presets">
              {CAPITAL_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className={`pfp-chip ${meta.startingCapital === p.value ? "is-active" : ""}`}
                  onClick={() => {
                    updateMeta((prev) => ({ ...prev, startingCapital: p.value }));
                    setShowCapEdit(false);
                    setToast(`Starting virtual capital set to ${p.label}.`);
                    triggerHaptic("select");
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {toast && <div className="pfp-toast" role="status">{toast}</div>}
        {error && <div className="pfp-error" role="alert">{error}</div>}

        {/* Hero KPIs */}
        <div className="pfp-hero-kpis">
          <div className="pfp-kpi pfp-kpi--featured">
            <span className="pfp-kpi-label">Current Value</span>
            <span className="pfp-kpi-val pfp-maskable">{fmtCurrency(summary.value)}</span>
            <span className="pfp-kpi-sub pfp-maskable">Invested {fmtCurrency(summary.invested)}</span>
          </div>
          <div className="pfp-kpi">
            <span className="pfp-kpi-label">Unrealised P&amp;L</span>
            <span className={`pfp-kpi-val pfp-maskable ${dirClass(dirOf(summary.pnl))}`}>
              {fmtDirCurrency(summary.pnl)}
            </span>
            <span className={`pfp-kpi-sub ${dirClass(dirOf(summary.pnlPct))}`}>
              {fmtDirPct(summary.pnlPct)} overall
            </span>
          </div>
          <div className="pfp-kpi">
            <span className="pfp-kpi-label">Day&apos;s P&amp;L</span>
            <span className={`pfp-kpi-val pfp-maskable ${dirClass(dirOf(summary.dayPnl))}`}>
              {fmtDirCurrency(summary.dayPnl)}
            </span>
            <span className="pfp-kpi-sub pfp-maskable">Realised net: {fmtDirCurrency(perf.netRealized)}</span>
          </div>
          <div className="pfp-kpi">
            <span className="pfp-kpi-label">Available Cash</span>
            <span className="pfp-kpi-val pfp-maskable">{fmtCurrency(availableCash)}</span>
            <span className="pfp-kpi-sub pfp-maskable">Est. charges: {fmtCurrency(perf.totalCharges)}</span>
          </div>
        </div>

        {/* Capital Deployment Bar */}
        <div className="pfp-deploy">
          <div className="pfp-deploy-head">
            <span>Capital deployed</span>
            <strong>{deployedPct.toFixed(1)}% of <span className="pfp-maskable">{fmtCurrency(meta.startingCapital)}</span></strong>
          </div>
          <div className="pfp-deploy-track">
            <div className="pfp-deploy-fill" style={{ width: `${deployedPct}%` }} />
          </div>
        </div>

        <PortfolioAuthBanner />

        {/* Sliding 4-Tab Bar */}
        <div className="pfp-tabs" role="tablist" aria-label="Paper portfolio sections">
          <span
            className="pfp-tabs-thumb"
            style={{ transform: `translateX(${tabIndex * 100}%)` }}
            aria-hidden="true"
          />
          <button
            type="button"
            role="tab"
            aria-selected={tab === "holdings"}
            className={`pfp-tab ${tab === "holdings" ? "is-active" : ""}`}
            onClick={() => { triggerHaptic("select"); setTab("holdings"); }}
          >
            Holdings <span className="pfp-tab-count">{summary.rows.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "trade"}
            className={`pfp-tab ${tab === "trade" ? "is-active" : ""}`}
            onClick={() => { triggerHaptic("select"); setTab("trade"); }}
          >
            Buy / Sell
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "analytics"}
            className={`pfp-tab ${tab === "analytics" ? "is-active" : ""}`}
            onClick={() => { triggerHaptic("select"); setTab("analytics"); }}
          >
            Analytics
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "journal"}
            className={`pfp-tab ${tab === "journal" ? "is-active" : ""}`}
            onClick={() => { triggerHaptic("select"); setTab("journal"); }}
          >
            Journal <span className="pfp-tab-count">{journal.length}</span>
          </button>
        </div>

        {/* ==================== TAB 1: HOLDINGS ==================== */}
        {tab === "holdings" && (
          <>
            {meta.pendingOrders.length > 0 && (
              <section className="pfp-pending" aria-label="Pending limit orders">
                <div className="pfp-pending-head">
                  <span>Pending Limit Orders ({meta.pendingOrders.length})</span>
                  <span>Simulated manual trigger</span>
                </div>
                {meta.pendingOrders.map((ord) => {
                  const curLtp = quotes[ord.symbol]?.ltp;
                  const triggered =
                    typeof curLtp === "number" &&
                    ((ord.side === "buy" && curLtp <= ord.limitPrice) ||
                      (ord.side === "sell" && curLtp >= ord.limitPrice));
                  return (
                    <div key={ord.id} className="pfp-pending-row">
                      <span>
                        <strong className={ord.side === "buy" ? "pfp-up" : "pfp-down"}>
                          {ord.side.toUpperCase()}
                        </strong>{" "}
                        {fmtNum(ord.qty)} <strong>{tickerOf(ord.symbol)}</strong> @{" "}
                        <span className="pfp-num">{fmtCurrency(ord.limitPrice)}</span>{" "}
                        <span className="muted small">({ord.product}{triggered ? " · Triggered!" : ""})</span>
                      </span>
                      <div className="pfp-pending-actions">
                        <button
                          type="button"
                          className="pfp-btn pfp-btn--sm pfp-btn--primary"
                          onClick={() => executePendingOrder(ord)}
                        >
                          Fill now
                        </button>
                        <button
                          type="button"
                          className="pfp-btn pfp-btn--sm"
                          onClick={() =>
                            updateMeta((prev) => ({
                              ...prev,
                              pendingOrders: prev.pendingOrders.filter((p) => p.id !== ord.id),
                            }))
                          }
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {summary.rows.length === 0 ? (
              <div className="pfp-empty">
                <h3>Your paper desk is empty</h3>
                <p>
                  Place your first simulated NIFTY 500 trade with realistic Indian STT, GST &amp; DP charges, or load a starter blue-chip basket to explore live analytics.
                </p>
                <div className="pfp-empty-actions">
                  <button
                    type="button"
                    className="pfp-btn pfp-btn--primary"
                    onClick={() => setTab("trade")}
                  >
                    Open Buy / Sell Ticket
                  </button>
                  <button
                    type="button"
                    className="pfp-btn"
                    onClick={loadSamplePortfolio}
                  >
                    Load Sample Portfolio
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="pfp-toolbar">
                  <input
                    className="pfp-search"
                    type="search"
                    placeholder="Filter holdings by symbol or name…"
                    value={holdSearch}
                    onChange={(e) => setHoldSearch(e.target.value)}
                  />
                  <select
                    className="pfp-sort-sel"
                    aria-label="Sort holdings"
                    value={holdSort}
                    onChange={(e) => setHoldSort(e.target.value as HoldingSort)}
                  >
                    <option value="value">Sort: Value</option>
                    <option value="pnl">Sort: P&amp;L ₹</option>
                    <option value="pnlPct">Sort: P&amp;L %</option>
                    <option value="symbol">Sort: Symbol</option>
                  </select>
                  <button
                    type="button"
                    className="pfp-btn pfp-btn--primary pfp-btn--sm"
                    onClick={() => setTab("trade")}
                  >
                    + New Trade
                  </button>
                </div>

                <div className="pfp-holds">
                  {filteredRows.map((r) => {
                    const sym = r.holding.symbol;
                    const hm = meta.holdingsMeta[sym];
                    const sig = signals[sym] ?? null;
                    const entry = evaluateEntry(r.holding.avgPrice, analytics[sym], quotes[sym]);
                    const exit = exitAdvice(r, sig);
                    const effSl = hm?.stopLoss ?? r.stopPrice;
                    const effTgt = hm?.target;
                    const barPos =
                      effTgt && effTgt > effSl
                        ? Math.max(0, Math.min(100, ((r.ltp - effSl) / (effTgt - effSl)) * 100))
                        : null;

                    return (
                      <article key={sym} className={`pfp-hold ${r.stopHit ? "pfp-hold--stop" : ""}`}>
                        <header className="pfp-hold-head">
                          <button type="button" className="pfp-hold-id" onClick={() => onOpen(sym)}>
                            <div className="pfp-hold-sym-row">
                              <span className="pfp-hold-sym">{tickerOf(sym)}</span>
                              <span className={`pfp-tag ${hm?.product === "MIS" ? "pfp-tag--mis" : ""}`}>
                                {hm?.product ?? "CNC"}
                              </span>
                              {summary.value > 0 && (
                                <span className="pfp-weight-pill">
                                  {(((r.holding.qty * r.ltp) / summary.value) * 100).toFixed(1)}% wt
                                </span>
                              )}
                              {hm?.strategy && <span className="pfp-tag">{hm.strategy}</span>}
                              {sig && <VerdictChip verdict={sig.verdict} full />}
                            </div>
                            <span className="pfp-hold-name">{r.stock?.name}</span>
                          </button>

                          <div className={`pfp-hold-pnl pfp-maskable ${dirClass(dirOf(r.pnl))}`}>
                            {fmtDirCurrency(r.pnl)}
                            <small>{fmtDirPct(r.pnlPct)}</small>
                          </div>
                        </header>

                        <div className="pfp-hold-grid">
                          <div className="pfp-cell">
                            <span>Qty</span>
                            <strong>{fmtNum(r.holding.qty)}</strong>
                          </div>
                          <div className="pfp-cell">
                            <span>Avg Price</span>
                            <strong>{fmtCurrency(r.holding.avgPrice)}</strong>
                          </div>
                          <div className="pfp-cell">
                            <span>LTP</span>
                            <strong>{fmtCurrency(r.ltp)}</strong>
                          </div>
                          <div className="pfp-cell">
                            <span>{hm?.stopLoss ? "Custom SL" : "Trail SL (3.5%)"}</span>
                            <strong className={r.stopHit ? "pfp-down" : ""}>{fmtCurrency(effSl)}</strong>
                          </div>
                          <div className="pfp-cell">
                            <span>Target</span>
                            <strong className="pfp-up">{effTgt ? fmtCurrency(effTgt) : "—"}</strong>
                          </div>
                        </div>

                        {barPos !== null && (
                          <div className="pfp-sl-bar" aria-label="Price position between stop loss and target">
                            <div className="pfp-sl-labels">
                              <span>SL {fmtCurrency(effSl)}</span>
                              <span>LTP {fmtCurrency(r.ltp)}</span>
                              <span>TGT {fmtCurrency(effTgt!)}</span>
                            </div>
                            <div className="pfp-sl-track">
                              <span className="pfp-sl-dot" style={{ left: `${barPos}%` }} />
                            </div>
                          </div>
                        )}

                        {editingSym === sym && (
                          <div className="pfp-edit-row">
                            <input
                              type="number"
                              step="0.05"
                              placeholder="Stop Loss ₹"
                              value={editSl}
                              onChange={(e) => setEditSl(e.target.value)}
                            />
                            <input
                              type="number"
                              step="0.05"
                              placeholder="Target ₹"
                              value={editTarget}
                              onChange={(e) => setEditTarget(e.target.value)}
                            />
                            <input
                              type="text"
                              placeholder="Trade note"
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                            />
                            <div style={{ display: "flex", gap: 6 }}>
                              <button type="button" className="pfp-btn pfp-btn--sm pfp-btn--primary" onClick={() => saveHoldingEdit(sym)}>
                                Save
                              </button>
                              <button type="button" className="pfp-btn pfp-btn--sm" onClick={() => setEditingSym(null)}>
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        <ul className="advice" style={{ margin: 0 }}>
                          <li className={`adv-${entry.tone}`}>{entry.text}</li>
                          <li className="adv-ok">{protectionStatus(r)}</li>
                          <li className={`adv-${exit.tone}`}>{exit.text}</li>
                        </ul>

                        {hm?.note && <div className="pfp-hold-note">Note: “{hm.note}”</div>}

                        <div className="pfp-hold-actions">
                          <div className="pfp-hold-btns">
                            <button type="button" className="pfp-btn pfp-btn--sm pfp-btn--buy" onClick={() => openQuickTicket(sym, "buy", r.ltp)}>
                              + Add
                            </button>
                            <button type="button" className="pfp-btn pfp-btn--sm" onClick={() => openQuickTicket(sym, "sell", r.ltp)}>
                              − Reduce
                            </button>
                            <button
                              type="button"
                              className="pfp-btn pfp-btn--sm"
                              onClick={() => {
                                setEditingSym(editingSym === sym ? null : sym);
                                setEditSl(hm?.stopLoss ? String(hm.stopLoss) : "");
                                setEditTarget(hm?.target ? String(hm.target) : "");
                                setEditNote(hm?.note ?? "");
                              }}
                            >
                              SL / Target
                            </button>
                            <button type="button" className="pfp-btn pfp-btn--sm" onClick={() => onOpen(sym)}>
                              Chart
                            </button>
                          </div>
                          <button
                            type="button"
                            className="pfp-btn pfp-btn--sm pfp-btn--sell"
                            onClick={() => {
                              const ch = computeIndianCharges("sell", r.holding.qty, r.ltp, hm?.product ?? "CNC");
                              onTrade(sym, "sell", r.holding.qty, r.ltp);
                              updateMeta((prev) => ({
                                ...prev,
                                tradesMeta: {
                                  ...prev.tradesMeta,
                                  [tradeMetaKey({ t: Date.now(), symbol: sym, side: "sell" })]: {
                                    product: hm?.product ?? "CNC",
                                    strategy: hm?.strategy,
                                    note: "Full exit at LTP",
                                    charges: ch.total,
                                  },
                                },
                              }));
                              setToast(`Closed ${fmtNum(r.holding.qty)} ${tickerOf(sym)} @ ${fmtCurrency(r.ltp)}.`);
                              triggerHaptic("medium");
                            }}
                          >
                            Exit All
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}

        {/* ==================== TAB 2: BUY / SELL ORDER TICKET ==================== */}
        {tab === "trade" && (
          <div className="pfp-ticket-grid">
            <div className="pfp-ticket">
              <div className="pfp-side-toggle">
                <button
                  type="button"
                  className={`pfp-side-btn ${side === "buy" ? "is-buy" : ""}`}
                  onClick={() => { setSide("buy"); triggerHaptic("select"); }}
                >
                  BUY
                </button>
                <button
                  type="button"
                  className={`pfp-side-btn ${side === "sell" ? "is-sell" : ""}`}
                  onClick={() => { setSide("sell"); triggerHaptic("select"); }}
                >
                  SELL
                </button>
              </div>

              <div className="pfp-field">
                <label htmlFor="pfp-sym-input">
                  <span>Stock Symbol (NIFTY 500)</span>
                  {selectedQuote?.ltp ? (
                    <span className={dirClass(dirOf(selectedQuote.changePct ?? 0))}>
                      LTP {fmtCurrency(selectedQuote.ltp)} ({fmtDirPct(selectedQuote.changePct ?? 0)})
                    </span>
                  ) : null}
                </label>
                <input
                  id="pfp-sym-input"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  placeholder="Search e.g. RELIANCE, TCS, HDFCBANK…"
                  value={symbolInput}
                  onFocus={() => setShowSuggest(true)}
                  onChange={(e) => {
                    setSymbolInput(e.target.value);
                    setShowSuggest(true);
                  }}
                />
                {showSuggest && suggestions.length > 0 && (
                  <div className="pfp-suggest" role="listbox">
                    {suggestions.map((st) => {
                      const q = quotes[st.symbol];
                      return (
                        <button
                          key={st.symbol}
                          type="button"
                          className="pfp-suggest-item"
                          onClick={() => pickSymbol(st)}
                        >
                          <div>
                            <div className="pfp-suggest-sym">{tickerOf(st.symbol)}</div>
                            <div className="pfp-suggest-name">{st.name}</div>
                          </div>
                          <div className="pfp-suggest-px">
                            <div>{q?.ltp ? fmtCurrency(q.ltp) : "—"}</div>
                            {q?.changePct !== undefined && (
                              <div className={dirClass(dirOf(q.changePct))}>{fmtDirPct(q.changePct)}</div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pfp-row-2">
                <div className="pfp-field">
                  <label htmlFor="pfp-prod">Product</label>
                  <select id="pfp-prod" value={product} onChange={(e) => setProduct(e.target.value as ProductType)}>
                    <option value="CNC">CNC (Delivery · ₹0 Brok.)</option>
                    <option value="MIS">MIS (Intraday · ₹20 max)</option>
                  </select>
                </div>
                <div className="pfp-field">
                  <label htmlFor="pfp-otype">Order Type</label>
                  <select id="pfp-otype" value={orderType} onChange={(e) => setOrderType(e.target.value as OrderType)}>
                    <option value="MARKET">MARKET (Instant)</option>
                    <option value="LIMIT">LIMIT (Pending Queue)</option>
                  </select>
                </div>
              </div>

              <div className="pfp-row-2">
                <div className="pfp-field">
                  <label htmlFor="pfp-qty">Quantity</label>
                  <input
                    id="pfp-qty"
                    type="number"
                    min="1"
                    step="1"
                    placeholder="Shares"
                    value={qtyInput}
                    onChange={(e) => setQtyInput(e.target.value)}
                  />
                </div>
                <div className="pfp-field">
                  <label htmlFor="pfp-price">
                    <span>{orderType === "LIMIT" ? "Limit Price ₹" : "Execution Price ₹"}</span>
                    {selectedLtp > 0 && (
                      <button
                        type="button"
                        style={{ background: "none", border: 0, color: "var(--accent)", cursor: "pointer", padding: 0, fontSize: 10 }}
                        onClick={() => setPriceInput(selectedLtp.toFixed(2))}
                      >
                        Use LTP
                      </button>
                    )}
                  </label>
                  <input
                    id="pfp-price"
                    type="number"
                    min="0"
                    step="0.05"
                    placeholder={selectedLtp > 0 ? selectedLtp.toFixed(2) : "₹ Price"}
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                  />
                </div>
              </div>

              <div className="pfp-cap-presets">
                <button type="button" className="pfp-chip" onClick={() => applyCapitalPreset(10_000)}>₹10K</button>
                <button type="button" className="pfp-chip" onClick={() => applyCapitalPreset(25_000)}>₹25K</button>
                <button type="button" className="pfp-chip" onClick={() => applyCapitalPreset(50_000)}>₹50K</button>
                <button type="button" className="pfp-chip" onClick={() => applyCapitalPreset(100_000)}>₹1L</button>
                <button type="button" className="pfp-chip" onClick={() => applyCapitalPreset(availableCash * 0.1)}>10% Cash</button>
              </div>

              <div className="pfp-row-2">
                <div className="pfp-field">
                  <label htmlFor="pfp-sl">Stop-Loss ₹ (optional)</label>
                  <input id="pfp-sl" type="number" step="0.05" placeholder="Risk exit" value={slInput} onChange={(e) => setSlInput(e.target.value)} />
                </div>
                <div className="pfp-field">
                  <label htmlFor="pfp-tgt">Target ₹ (optional)</label>
                  <input id="pfp-tgt" type="number" step="0.05" placeholder="Profit target" value={targetInput} onChange={(e) => setTargetInput(e.target.value)} />
                </div>
              </div>

              <div className="pfp-sizer">
                <div className="pfp-sizer-head">
                  <span>Position Risk Sizer</span>
                  <span>Max risk: {riskPct}% ({fmtCurrency((meta.startingCapital * riskPct) / 100)})</span>
                </div>
                <div className="pfp-sizer-row">
                  {([0.5, 1, 2] as const).map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      className={`pfp-chip ${riskPct === pct ? "is-active" : ""}`}
                      onClick={() => setRiskPct(pct)}
                    >
                      {pct}%
                    </button>
                  ))}
                  <button
                    type="button"
                    className="pfp-btn pfp-btn--sm pfp-btn--primary"
                    style={{ marginLeft: "auto" }}
                    onClick={autoSizeQty}
                  >
                    Auto-size Qty
                  </button>
                </div>
              </div>

              <div className="pfp-field">
                <label>Pre-Trade Checklist (optional)</label>
                <div className="pfp-checklist">
                  {CHECKLIST_ITEMS.map((item) => {
                    const checked = checklist.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        className={`pfp-check-pill ${checked ? "is-checked" : ""}`}
                        onClick={() => {
                          setChecklist((prev) =>
                            prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
                          );
                          triggerHaptic("select");
                        }}
                      >
                        {checked ? "✓ " : ""}{item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pfp-field">
                <label htmlFor="pfp-strat">Strategy Tag</label>
                <select id="pfp-strat" value={strategy} onChange={(e) => setStrategy(e.target.value as StrategyTag)}>
                  {STRATEGY_TAGS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              <div className="pfp-field">
                <label htmlFor="pfp-note">Trade Thesis / Note</label>
                <textarea
                  id="pfp-note"
                  placeholder="Why are you taking this setup? What invalidates it?"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                />
              </div>

              <button
                type="button"
                className={`pfp-btn ${side === "buy" ? "pfp-btn--buy" : "pfp-btn--sell"}`}
                onClick={submitOrder}
              >
                {orderType === "LIMIT"
                  ? `Queue ${side.toUpperCase()} Limit Order`
                  : `${side === "buy" ? "Execute Paper BUY" : "Execute Paper SELL"}`}
              </button>
            </div>

            {/* Live Indian Charges Breakdown */}
            <aside className="pfp-charges" aria-label="Estimated Indian statutory charges">
              <h3>Estimated Order &amp; Statutory Charges</h3>
              <div className="pfp-c-list">
                <div className="pfp-c-row"><span>Order Turnover</span><strong>{fmtCurrency(liveCharges.turnover)}</strong></div>
                <div className="pfp-c-row"><span>Brokerage ({product})</span><strong>{fmtCurrency(liveCharges.brokerage)}</strong></div>
                <div className="pfp-c-row"><span>STT ({product === "CNC" ? "0.1%" : "0.025% sell"})</span><strong>{fmtCurrency(liveCharges.stt)}</strong></div>
                <div className="pfp-c-row"><span>Exchange Txn (NSE)</span><strong>{fmtCurrency(liveCharges.exchangeTxn)}</strong></div>
                <div className="pfp-c-row"><span>SEBI Turnover Charge</span><strong>{fmtCurrency(liveCharges.sebi)}</strong></div>
                <div className="pfp-c-row"><span>Stamp Duty</span><strong>{fmtCurrency(liveCharges.stampDuty)}</strong></div>
                <div className="pfp-c-row"><span>GST (18%)</span><strong>{fmtCurrency(liveCharges.gst)}</strong></div>
                <div className="pfp-c-row"><span>DP Charge (CDSL sell)</span><strong>{fmtCurrency(liveCharges.dpCharge)}</strong></div>
              </div>
              <div className="pfp-c-total">
                <span>Total Charges ({liveCharges.effectivePct.toFixed(3)}%)</span>
                <span className="pfp-num">{fmtCurrency(liveCharges.total)}</span>
              </div>
              <div className="pfp-c-total">
                <span>{side === "buy" ? "Net Cash Required" : "Net Proceeds"}</span>
                <span className="pfp-num" style={{ color: side === "buy" ? "#7be3ff" : "var(--up)" }}>
                  {fmtCurrency(liveCharges.netCashImpact)}
                </span>
              </div>

              {riskReward && (
                <div className={`pfp-rr-pill ${riskReward.ratio < 1.5 ? "is-warn" : ""}`}>
                  <span>Risk : Reward</span>
                  <strong>1 : {riskReward.ratio.toFixed(2)}</strong>
                </div>
              )}

              <p className="muted small" style={{ margin: 0, lineHeight: 1.5 }}>
                Rates match standard Indian retail delivery &amp; intraday schedules (Zerodha-style). Zero orders are ever sent to a broker.
              </p>
            </aside>
          </div>
        )}

        {/* ==================== TAB 3: ANALYTICS & RISK ==================== */}
        {tab === "analytics" && (
          <>
            <div className="pfp-analytics-grid">
              <div className="pfp-card">
                <div className="pfp-card-head">
                  <h3>Portfolio Equity Curve</h3>
                  <span>{history.length} snapshot{history.length === 1 ? "" : "s"}</span>
                </div>
                <EquityCurveSvg history={history} invested={summary.invested} />
              </div>

              <div className="pfp-card">
                <div className="pfp-card-head">
                  <h3>Sector Allocation</h3>
                  <span>Interactive Donut</span>
                </div>
                {summary.rows.length === 0 ? (
                  <div className="muted small">Add positions to view sector allocation.</div>
                ) : (() => {
                  const exp = computePortfolioExposure(summary.rows, summary.value);
                  return (
                    <>
                      <AllocationDonut sectors={exp.sectors} totalValue={summary.value} zen={zen} />
                      <div className="muted small pfp-num">
                        {exp.diversificationLabel} · Top holding {exp.topStockSymbol ? tickerOf(exp.topStockSymbol) : "—"} ({exp.topStockWeightPct.toFixed(1)}%)
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            <PnlCalendarHeatmap journal={journal} />

            {strategyStats.length > 0 && (
              <div className="pfp-card">
                <div className="pfp-card-head">
                  <h3>Strategy Playbook Breakdown</h3>
                  <span>Realised by setup</span>
                </div>
                <div className="pfp-play-list">
                  {strategyStats.map((st) => (
                    <div key={st.tag} className="pfp-play-item">
                      <div className="pfp-play-head">
                        <span>{st.tag}</span>
                        <span className={`pfp-maskable ${dirClass(dirOf(st.pnl))}`}>{fmtDirCurrency(st.pnl)}</span>
                      </div>
                      <span className="pfp-play-meta">
                        {st.trades} trade{st.trades === 1 ? "" : "s"} · {st.winRate.toFixed(0)}% win rate
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pfp-card">
              <div className="pfp-card-head">
                <h3>Trading Performance Scorecard</h3>
                <span>{perf.closedTrades} closed trade{perf.closedTrades === 1 ? "" : "s"}</span>
              </div>
              <div className="pfp-risk-grid">
                <div className="pfp-kpi">
                  <span className="pfp-kpi-label">Win Rate</span>
                  <span className="pfp-kpi-val">{perf.winRatePct === null ? "—" : `${perf.winRatePct.toFixed(1)}%`}</span>
                  <span className="pfp-kpi-sub">{perf.wins}W · {perf.losses}L</span>
                </div>
                <div className="pfp-kpi">
                  <span className="pfp-kpi-label">Profit Factor</span>
                  <span className="pfp-kpi-val">
                    {perf.profitFactor === null ? "—" : perf.profitFactor === Infinity ? "∞" : perf.profitFactor.toFixed(2)}
                  </span>
                </div>
                <div className="pfp-kpi">
                  <span className="pfp-kpi-label">Gross Realised</span>
                  <span className={`pfp-kpi-val ${dirClass(dirOf(perf.grossRealized))}`}>{fmtDirCurrency(perf.grossRealized)}</span>
                </div>
                <div className="pfp-kpi">
                  <span className="pfp-kpi-label">Net After Charges</span>
                  <span className={`pfp-kpi-val ${dirClass(dirOf(perf.netRealized))}`}>{fmtDirCurrency(perf.netRealized)}</span>
                </div>
              </div>
            </div>

            <div className="pfp-card">
              <div className="pfp-card-head">
                <h3>Risk Diagnostics</h3>
                <span>{histStats ? `Last ${fmtNum(histStats.days)} sessions` : "Snapshot basis"}</span>
              </div>
              <div className="pfp-risk-grid">
                <div className="pfp-kpi">
                  <span className="pfp-kpi-label">Sharpe (6.5% rf)</span>
                  <span className="pfp-kpi-val">{sharpe === null ? "5+ days" : fmtNum(sharpe, 2)}</span>
                </div>
                <div className="pfp-kpi">
                  <span className="pfp-kpi-label">Max Drawdown</span>
                  <span className={`pfp-kpi-val ${mdd !== null && mdd < 0 ? "txt-down" : ""}`}>
                    {mdd === null ? "2+ days" : fmtDirPct(mdd)}
                  </span>
                </div>
                <div className="pfp-kpi">
                  <span className="pfp-kpi-label">Beta vs Nifty 50</span>
                  <span className="pfp-kpi-val">{beta === null ? "—" : fmtNum(beta, 2)}</span>
                </div>
                <div className="pfp-kpi">
                  <span className="pfp-kpi-label">Sortino Ratio</span>
                  <span className="pfp-kpi-val">{histStats?.sortino != null ? fmtNum(histStats.sortino, 2) : "—"}</span>
                </div>
              </div>
            </div>

            <PortfolioHealthXRay
              holdings={summary.rows.map((r) => ({
                symbol: r.holding.symbol,
                sector: stocks.find((s) => s.symbol === r.holding.symbol)?.sector || "Other",
                marketValue: r.holding.qty * r.ltp,
              }))}
              totalEquity={summary.value}
              beta={beta}
            />
          </>
        )}

        {/* ==================== TAB 4: JOURNAL & BACKUPS ==================== */}
        {tab === "journal" && (
          <>
            <div className="pfp-toolbar">
              <input
                className="pfp-search"
                type="search"
                placeholder="Search journal by symbol…"
                value={journalSearch}
                onChange={(e) => setJournalSearch(e.target.value)}
              />
              <div className="pfp-cap-presets">
                {(["all", "buy", "sell"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`pfp-chip ${journalFilter === f ? "is-active" : ""}`}
                    onClick={() => setJournalFilter(f)}
                  >
                    {f === "all" ? "All" : f === "buy" ? "Buys" : "Sells"}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="pfp-btn pfp-btn--sm pfp-btn--primary"
                onClick={() => {
                  const csv = buildTradebookCsv(journal, meta.tradesMeta);
                  downloadCsvFile("caveat-emptor-paper-tradebook.csv", csv);
                  setToast("Exported tradebook CSV.");
                }}
              >
                Export CSV
              </button>
            </div>

            {filteredJournal.length === 0 ? (
              <div className="pfp-empty" style={{ padding: "28px 18px" }}>
                <p>No trades match this filter yet.</p>
              </div>
            ) : (
              <div className="pfp-table-wrap">
                <table className="pfp-table">
                  <thead>
                    <tr>
                      <th>Time (IST)</th>
                      <th>Symbol</th>
                      <th>Side</th>
                      <th>Strategy</th>
                      <th className="num-col">Qty</th>
                      <th className="num-col">Price</th>
                      <th className="num-col">Charges</th>
                      <th className="num-col">Realised</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredJournal.map((j, idx) => {
                      const tm = meta.tradesMeta[tradeMetaKey(j)];
                      const estCh = tm
                        ? tm.charges
                        : computeIndianCharges(j.side, j.qty, j.price, "CNC").total;
                      return (
                        <tr key={`${j.t}-${j.symbol}-${j.side}-${idx}`}>
                          <td className="pfp-num">
                            {new Date(j.t).toLocaleString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: false,
                            })}
                          </td>
                          <td>
                            <strong>{tickerOf(j.symbol)}</strong>
                            {tm?.note && <div className="muted small">{tm.note}</div>}
                          </td>
                          <td>
                            <span className={j.side === "buy" ? "pfp-up" : "pfp-down"}>
                              {j.side.toUpperCase()}
                            </span>
                          </td>
                          <td className="muted small">{tm?.strategy ?? tm?.product ?? "CNC"}</td>
                          <td className="num-col">{fmtNum(j.qty)}</td>
                          <td className="num-col">{fmtCurrency(j.price)}</td>
                          <td className="num-col muted">{fmtCurrency(estCh)}</td>
                          <td className={`num-col ${j.realized === undefined ? "" : dirClass(dirOf(j.realized))}`}>
                            {j.realized === undefined ? "—" : fmtDirCurrency(j.realized)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="backup-row">
              <button type="button" className="btn btn-ghost" onClick={onExport}>
                Export JSON backup
              </button>
              <label className="btn btn-ghost">
                Import JSON backup
                <input
                  type="file"
                  accept="application/json,.json"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    file.text().then(
                      (t) => {
                        setImportMsg("");
                        setPendingBackup({ name: file.name, text: t });
                      },
                      () => setImportMsg("Could not read that file.")
                    );
                  }}
                />
              </label>
              {notify !== "unsupported" && notify !== "granted" && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    void Notification.requestPermission().then((p) => setNotify(p));
                  }}
                >
                  Enable stop alerts
                </button>
              )}
              {notify === "granted" && (
                <span className="muted small">Stop alerts on (while open)</span>
              )}
              {importMsg && <span className="muted small">{importMsg}</span>}
            </div>

            {pendingBackup && (
              <div className="confirm-bar" role="region" aria-label="Confirm portfolio backup import">
                <span>
                  Replace your current holdings, journal, and watchlist with{" "}
                  <strong>{pendingBackup.name}</strong>?
                </span>
                <div className="confirm-actions">
                  <button
                    type="button"
                    className="btn btn-accent"
                    onClick={() => {
                      setImportMsg(onImport(pendingBackup.text));
                      setPendingBackup(null);
                    }}
                  >
                    Confirm import
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => setPendingBackup(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );

  if (inline) return content;
  return (
    <div className="modal-backdrop pfp-backdrop" onClick={onClose}>
      {content}
    </div>
  );
}
