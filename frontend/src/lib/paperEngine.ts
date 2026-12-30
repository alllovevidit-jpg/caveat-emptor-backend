/**
 * Realistic Indian NSE Paper Trading Engine (browser-local, zero tracking).
 * Models Zerodha-style CNC (Delivery) & MIS (Intraday) statutory charges,
 * virtual capital accounting, custom SL/Target levels, strategy tags,
 * trade notes, pending limit orders, and Zerodha Console-style analytics.
 */
import type { JournalEntry } from "../types/market";

export type ProductType = "CNC" | "MIS";
export type OrderType = "MARKET" | "LIMIT";
export type StrategyTag = "Swing" | "Breakout" | "Pullback" | "Long-Term" | "Momentum" | "Reversal";

export const STRATEGY_TAGS: StrategyTag[] = [
  "Swing",
  "Breakout",
  "Pullback",
  "Long-Term",
  "Momentum",
  "Reversal",
];

export const CAPITAL_PRESETS = [
  { label: "₹1L", value: 100_000 },
  { label: "₹5L", value: 500_000 },
  { label: "₹10L", value: 1_000_000 },
  { label: "₹25L", value: 2_500_000 },
  { label: "₹50L", value: 5_000_000 },
];

export interface IndianChargeBreakdown {
  turnover: number;
  brokerage: number;
  stt: number;
  exchangeTxn: number;
  sebi: number;
  stampDuty: number;
  gst: number;
  dpCharge: number;
  total: number;
  effectivePct: number;
  netCashImpact: number; // positive = debit on buy / credit on sell
}

/**
 * Computes itemized Indian NSE statutory charges using standard retail rates:
 * - CNC Delivery: ₹0 brokerage, 0.1% STT (buy & sell), 0.015% stamp (buy),
 *   0.00297% NSE txn, 0.0001% SEBI, 18% GST on (brokerage + txn + SEBI), ₹15.34 DP on sell.
 * - MIS Intraday: min(₹20, 0.03%) brokerage, 0.025% STT (sell), 0.003% stamp (buy),
 *   0.00297% NSE txn, 0.0001% SEBI, 18% GST, ₹0 DP.
 */
export function computeIndianCharges(
  side: "buy" | "sell",
  qty: number,
  price: number,
  product: ProductType = "CNC"
): IndianChargeBreakdown {
  const turnover = Math.max(0, qty * price);
  if (turnover <= 0) {
    return {
      turnover: 0,
      brokerage: 0,
      stt: 0,
      exchangeTxn: 0,
      sebi: 0,
      stampDuty: 0,
      gst: 0,
      dpCharge: 0,
      total: 0,
      effectivePct: 0,
      netCashImpact: 0,
    };
  }

  const brokerage = product === "MIS" ? Math.min(20, turnover * 0.0003) : 0;
  const stt =
    product === "CNC"
      ? turnover * 0.001
      : side === "sell"
        ? turnover * 0.00025
        : 0;
  const exchangeTxn = turnover * 0.0000297;
  const sebi = turnover * 0.000001; // ₹10 per crore
  const stampDuty =
    side === "buy" ? turnover * (product === "CNC" ? 0.00015 : 0.00003) : 0;
  const gst = 0.18 * (brokerage + exchangeTxn + sebi);
  const dpCharge = product === "CNC" && side === "sell" ? 15.93 : 0;

  const total = brokerage + stt + exchangeTxn + sebi + stampDuty + gst + dpCharge;
  const effectivePct = (total / turnover) * 100;
  const netCashImpact = side === "buy" ? turnover + total : Math.max(0, turnover - total);

  return {
    turnover,
    brokerage,
    stt,
    exchangeTxn,
    sebi,
    stampDuty,
    gst,
    dpCharge,
    total,
    effectivePct,
    netCashImpact,
  };
}

export interface HoldingMeta {
  stopLoss?: number;
  target?: number;
  product: ProductType;
  strategy?: StrategyTag;
  note?: string;
}

export interface TradeMeta {
  product: ProductType;
  strategy?: StrategyTag;
  note?: string;
  charges: number;
}

export interface PendingOrder {
  id: string;
  symbol: string;
  side: "buy" | "sell";
  qty: number;
  limitPrice: number;
  product: ProductType;
  strategy?: StrategyTag;
  note?: string;
  stopLoss?: number;
  target?: number;
  createdAt: number;
}

export interface PaperMetaStore {
  startingCapital: number;
  holdingsMeta: Record<string, HoldingMeta>;
  tradesMeta: Record<string, TradeMeta>; // keyed by `${t}|${symbol}|${side}`
  pendingOrders: PendingOrder[];
}

const META_KEY = "ce:paper:meta:v1";

export const DEFAULT_META: PaperMetaStore = {
  startingCapital: 1_000_000,
  holdingsMeta: {},
  tradesMeta: {},
  pendingOrders: [],
};

export function tradeMetaKey(entry: Pick<JournalEntry, "t" | "symbol" | "side">): string {
  return `${entry.t}|${entry.symbol}|${entry.side}`;
}

export function loadPaperMeta(): PaperMetaStore {
  if (typeof window === "undefined") return { ...DEFAULT_META };
  try {
    const raw = window.localStorage.getItem(META_KEY);
    if (!raw) return { ...DEFAULT_META };
    const parsed = JSON.parse(raw) as Partial<PaperMetaStore>;
    return {
      startingCapital:
        typeof parsed.startingCapital === "number" && parsed.startingCapital > 0
          ? parsed.startingCapital
          : DEFAULT_META.startingCapital,
      holdingsMeta: parsed.holdingsMeta && typeof parsed.holdingsMeta === "object" ? parsed.holdingsMeta : {},
      tradesMeta: parsed.tradesMeta && typeof parsed.tradesMeta === "object" ? parsed.tradesMeta : {},
      pendingOrders: Array.isArray(parsed.pendingOrders) ? parsed.pendingOrders : [],
    };
  } catch {
    return { ...DEFAULT_META };
  }
}

export function savePaperMeta(meta: PaperMetaStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage quota errors
  }
}

export interface TradePerformance {
  closedTrades: number;
  wins: number;
  losses: number;
  winRatePct: number | null;
  grossRealized: number;
  totalCharges: number;
  netRealized: number;
  avgWin: number | null;
  avgLoss: number | null;
  profitFactor: number | null;
  expectancy: number | null;
  bestTrade: number | null;
  worstTrade: number | null;
}

export function computeTradePerformance(
  journal: JournalEntry[],
  tradesMeta: Record<string, TradeMeta>
): TradePerformance {
  let wins = 0;
  let losses = 0;
  let sumWins = 0;
  let sumLosses = 0;
  let grossRealized = 0;
  let totalCharges = 0;
  let bestTrade: number | null = null;
  let worstTrade: number | null = null;

  for (const j of journal) {
    const tm = tradesMeta[tradeMetaKey(j)];
    const estCharges = tm
      ? tm.charges
      : computeIndianCharges(j.side, j.qty, j.price, "CNC").total;
    totalCharges += estCharges;

    if (j.side === "sell" && typeof j.realized === "number") {
      grossRealized += j.realized;
      if (j.realized > 0) {
        wins += 1;
        sumWins += j.realized;
      } else if (j.realized < 0) {
        losses += 1;
        sumLosses += Math.abs(j.realized);
      }
      if (bestTrade === null || j.realized > bestTrade) bestTrade = j.realized;
      if (worstTrade === null || j.realized < worstTrade) worstTrade = j.realized;
    }
  }

  const closedTrades = wins + losses;
  const winRatePct = closedTrades > 0 ? (wins / closedTrades) * 100 : null;
  const avgWin = wins > 0 ? sumWins / wins : null;
  const avgLoss = losses > 0 ? -(sumLosses / losses) : null;
  const profitFactor = sumLosses > 0 ? sumWins / sumLosses : sumWins > 0 ? Infinity : null;
  const expectancy = closedTrades > 0 ? grossRealized / closedTrades : null;

  return {
    closedTrades,
    wins,
    losses,
    winRatePct,
    grossRealized,
    totalCharges,
    netRealized: grossRealized - totalCharges,
    avgWin,
    avgLoss,
    profitFactor,
    expectancy,
    bestTrade,
    worstTrade,
  };
}

/**
 * Generates a clean Zerodha Console-style CSV tradebook download string.
 */
export function buildTradebookCsv(
  journal: JournalEntry[],
  tradesMeta: Record<string, TradeMeta>
): string {
  const header = [
    "Timestamp (IST)",
    "Symbol",
    "Side",
    "Product",
    "Quantity",
    "Price (INR)",
    "Turnover (INR)",
    "Est. Charges (INR)",
    "Gross Realized P&L (INR)",
    "Strategy",
    "Note",
  ];

  const rows = journal.map((j) => {
    const tm = tradesMeta[tradeMetaKey(j)];
    const product = tm?.product ?? "CNC";
    const charges = tm ? tm.charges : computeIndianCharges(j.side, j.qty, j.price, product).total;
    const turnover = j.qty * j.price;
    const dateStr = new Date(j.t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;

    return [
      escape(dateStr),
      escape(j.symbol.replace(/\.NS$/i, "")),
      j.side.toUpperCase(),
      product,
      String(j.qty),
      j.price.toFixed(2),
      turnover.toFixed(2),
      charges.toFixed(2),
      j.realized === undefined ? "" : j.realized.toFixed(2),
      escape(tm?.strategy ?? ""),
      escape(tm?.note ?? ""),
    ].join(",");
  });

  return [header.join(","), ...rows].join("\n");
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
