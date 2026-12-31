import { fmtCurrency, fmtNum, fmtPct, IST_OFFSET } from "./format";
import type {
  Analytics,
  AnaWire,
  Backtest,
  BtBucket,
  CustomStock,
  Evidence,
  HistStats,
  HistoryPoint,
  Holding,
  JournalEntry,
  PortfolioRow,
  PortfolioSummary,
  Quote,
  Signal,
  Sizing,
  Stock,
  Verdict,
} from "../types/market";

export const TRAILING_STOP_PCT = 0.035;
export const RISK_FREE_ANNUAL = 0.065;
export const DEFAULT_RISK_BUDGET = 50000;
// CE-016: Exact reference match to backend indian_cost_breakdown() on ₹1,00,000 CNC delivery trade.
// For exact per-trade statutory charges (including fixed ₹15.93 sell DP fee), use indianPaperCosts.ts.
export const COST_PCT = 0.3236;
export const COST_NOTE = `${COST_PCT}% ref round-trip Indian delivery cost on ₹1L (excl. fixed ₹15.93 DP scaling; use indianPaperCosts.ts for exact trade totals)`;
export const TARGET_PCT = 0.08;
export const HARD_STOP_PCT = 0.05;

export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
export const average = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export const fromAnaWire = (a: AnaWire): Analytics => ({
  rsi: a.r,
  sma20: a.s20,
  sma50: a.s50,
  atr: a.atr,
  beta: a.b,
  hi52: a.h,
  lo52: a.l,
  ret30: a.r30,
  macdHist: a.mh ?? null,
  pctB: a.pb ?? null,
  vol: a.v ?? null,
  ret6: a.r6 ?? null,
  chandelier: a.ch ?? null,
  hist: a.hist ?? [],
});

export const isBuy = (v: Verdict): boolean => v === "STRONG BUY" || v === "ACCUMULATE";
export const isSell = (v: Verdict): boolean => v === "SELL / BOOK PROFIT";
export const verdictShort = (v: Verdict): string =>
  v === "STRONG BUY" ? "Strong" : v === "ACCUMULATE" ? "Positive" : v === "HOLD" ? "Neutral" : "Weak";
export const verdictLabel = (v: Verdict): string => `Technical label: ${verdictShort(v)}`;
export const verdictClass = (v: Verdict): string =>
  v === "STRONG BUY" ? "v-strong" : v === "ACCUMULATE" ? "v-accum" : v === "HOLD" ? "v-hold" : "v-sell";
export const verdictColor = (v: Verdict): string =>
  v === "STRONG BUY" ? "var(--up)" : v === "ACCUMULATE" ? "var(--accent)" : v === "HOLD" ? "var(--warn)" : "var(--down)";

export function computeSignal(
  q: Quote | undefined,
  a: Analytics | undefined,
  opts?: { allowUnverified?: boolean }
): Signal | null {
  if (!q || !Number.isFinite(q.ltp) || q.ltp <= 0) return null;
  // CE-027: Suppress rule-based scores on unverified/estimated timestamps during live research
  if (!opts?.allowUnverified && (q.freshnessStatus === "UNKNOWN" || q.timestampEstimated === true)) {
    return null;
  }
  const price = q.ltp;
  const hi52 = a?.hi52 ?? q.y52h ?? null;
  const lo52 = a?.lo52 ?? q.y52l ?? null;
  const ret30 = a?.ret30 ?? q.c30 ?? null;
  const rsi = a?.rsi ?? null;
  const sma20 = a?.sma20 ?? null;
  const sma50 = a?.sma50 ?? null;
  if (rsi === null && sma50 === null && ret30 === null) return preliminarySignal(q, hi52, lo52);

  const pos52 = hi52 !== null && lo52 !== null && hi52 > lo52 ? (price - lo52) / (hi52 - lo52) : null;

  let s = 50;
  if (sma50 !== null) s += price > sma50 ? 12 : -12;
  if (sma20 !== null) s += price > sma20 ? 6 : -6;
  if (rsi !== null) {
    if (rsi >= 75) s -= 8;
    else if (rsi >= 60) s += 8;
    else if (rsi >= 45) s += 4;
    else if (rsi >= 30) s -= 4;
    else s -= 6;
  }
  if (ret30 !== null) s += clamp(ret30, -20, 20) * 0.7;
  s += clamp(q.changePct, -4, 4) * 1.5;
  if (pos52 !== null) {
    if (pos52 >= 0.85) s += 5;
    else if (pos52 <= 0.15) s -= 6;
  }
  const score = Math.round(clamp(s, 1, 99));

  const bookProfit = rsi !== null && rsi >= 75 && (ret30 ?? 0) >= 8;
  const verdict: Verdict = bookProfit
    ? "SELL / BOOK PROFIT"
    : score >= 72
      ? "STRONG BUY"
      : score >= 58
        ? "ACCUMULATE"
        : score >= 42
          ? "HOLD"
          : "SELL / BOOK PROFIT";

  const catalysts: string[] = [];
  if (hi52 !== null && price >= hi52 * 0.98) catalysts.push(`Trading near its 52-week high of ${fmtCurrency(hi52)}`);
  else if (lo52 !== null && price <= lo52 * 1.03) catalysts.push(`Trading near its 52-week low of ${fmtCurrency(lo52)}`);
  if (rsi !== null && rsi >= 70) catalysts.push(`Overbought: RSI at ${fmtNum(rsi, 0)}`);
  else if (rsi !== null && rsi <= 30) catalysts.push(`Oversold: RSI at ${fmtNum(rsi, 0)}`);
  if (sma20 !== null && sma50 !== null) {
    if (price > sma20 && price > sma50) catalysts.push("Uptrend: above its 20-day and 50-day averages");
    else if (price < sma20 && price < sma50) catalysts.push("Downtrend: below its 20-day and 50-day averages");
  }
  if (ret30 !== null && Math.abs(ret30) >= 10) {
    catalysts.push(`${ret30 > 0 ? "Up" : "Down"} ${fmtNum(Math.abs(ret30), 1)}% in the last month`);
  }
  if (q.prevClose > 0 && q.open > 0) {
    const gap = ((q.open - q.prevClose) / q.prevClose) * 100;
    if (Math.abs(gap) >= 1.5) catalysts.push(`Gapped ${gap > 0 ? "up" : "down"} ${fmtNum(Math.abs(gap), 1)}% at the open`);
  }
  if (Math.abs(q.changePct) >= 3) catalysts.push(`Sharp move today: ${fmtPct(q.changePct)}`);

  const atr = a?.atr ?? null;
  const stop = price * (1 - HARD_STOP_PCT);
  const conviction = score >= 72 || score <= 28 ? "High score (rule-based)" : "Technical momentum";

  return {
    score,
    verdict,
    rsi,
    stop,
    stopBasis: "5% hard stop below the price",
    atr,
    target: price * (1 + TARGET_PCT),
    conviction,
    catalysts: catalysts.slice(0, 3),
    partial: false,
  };
}

export function preliminarySignal(q: Quote, hi52: number | null, lo52: number | null): Signal {
  const price = q.ltp;
  const dayPos = q.high > q.low ? (price - q.low) / (q.high - q.low) : 0.5;
  let s = 50 + clamp(q.changePct, -5, 5) * 4 + (dayPos - 0.5) * 12;
  if (hi52 !== null && lo52 !== null && hi52 > lo52) {
    const pos = (price - lo52) / (hi52 - lo52);
    if (pos >= 0.85) s += 4;
    else if (pos <= 0.15) s -= 4;
  }
  const score = Math.round(clamp(s, 8, 92));
  const verdict: Verdict = score >= 62 ? "ACCUMULATE" : score <= 38 ? "SELL / BOOK PROFIT" : "HOLD";
  const catalysts: string[] = [];
  if (Math.abs(q.changePct) >= 2) catalysts.push(`${q.changePct > 0 ? "Up" : "Down"} ${fmtNum(Math.abs(q.changePct), 1)}% in the latest session`);
  if (dayPos >= 0.85 && q.high > q.low) catalysts.push("Closing near the top of the day's range");
  else if (dayPos <= 0.15 && q.high > q.low) catalysts.push("Closing near the bottom of the day's range");
  if (q.prevClose > 0 && q.open > 0) {
    const gap = ((q.open - q.prevClose) / q.prevClose) * 100;
    if (Math.abs(gap) >= 1.5) catalysts.push(`Gapped ${gap > 0 ? "up" : "down"} ${fmtNum(Math.abs(gap), 1)}% at the open`);
  }
  if (hi52 !== null && price >= hi52 * 0.98) catalysts.push(`Trading near its 52-week high of ${fmtCurrency(hi52)}`);
  else if (lo52 !== null && price <= lo52 * 1.03) catalysts.push(`Trading near its 52-week low of ${fmtCurrency(lo52)}`);
  return {
    score,
    verdict,
    rsi: null,
    stop: price * (1 - HARD_STOP_PCT),
    stopBasis: "5% hard stop below the price",
    atr: null,
    target: price * (1 + TARGET_PCT),
    conviction: "Technical momentum",
    catalysts: catalysts.slice(0, 3),
    partial: true,
  };
}

export function summarizePortfolio(
  holdings: Holding[],
  quotes: Record<string, Quote>,
  universe: Stock[]
): PortfolioSummary {
  const bySymbol = new Map(universe.map((st) => [st.symbol, st] as const));
  const rows: PortfolioRow[] = holdings.map((h) => {
    const stock = bySymbol.get(h.symbol);
    const q = quotes[h.symbol];
    const ltp = q?.ltp ?? h.avgPrice;
    const prevClose = q?.prevClose && q.prevClose > 0 ? q.prevClose : ltp;
    const invested = h.qty * h.avgPrice;
    const value = h.qty * ltp;
    const pnl = value - invested;
    const peak = Math.max(h.peak, ltp, h.avgPrice);
    const stopPrice = peak * (1 - TRAILING_STOP_PCT);
    return {
      holding: h,
      stock,
      ltp,
      prevClose,
      invested,
      value,
      pnl,
      pnlPct: invested > 0 ? (pnl / invested) * 100 : 0,
      stopPrice,
      stopHit: ltp <= stopPrice,
      hasLive: Boolean(q),
    };
  });
  const invested = rows.reduce((a, r) => a + r.invested, 0);
  const value = rows.reduce((a, r) => a + r.value, 0);
  const pnl = value - invested;
  const dayPnl = rows.reduce((a, r) => a + r.holding.qty * (r.ltp - r.prevClose), 0);
  return {
    rows,
    invested,
    value,
    pnl,
    pnlPct: invested > 0 ? (pnl / invested) * 100 : 0,
    dayPnl,
    hasLive: rows.some((r) => r.hasLive),
  };
}

function dailyReturns(history: HistoryPoint[]): number[] {
  const out: number[] = [];
  for (let k = 1; k < history.length; k++) {
    const prev = history[k - 1];
    const cur = history[k];
    if (prev.v > 0) out.push((cur.v - prev.v - (cur.i - prev.i)) / prev.v);
  }
  return out;
}

export function computeSharpeRatio(history: HistoryPoint[]): number | null {
  const rets = dailyReturns(history);
  if (rets.length < 5) return null;
  const mean = rets.reduce((a, r) => a + r, 0) / rets.length;
  const variance = rets.reduce((a, r) => a + (r - mean) ** 2, 0) / (rets.length - 1);
  const sd = Math.sqrt(variance);
  if (sd === 0) return null;
  const rfDaily = Math.pow(1 + RISK_FREE_ANNUAL, 1 / 252) - 1;
  return ((mean - rfDaily) / sd) * Math.sqrt(252);
}

export function computeMaxDrawdown(history: HistoryPoint[]): number | null {
  const rets = dailyReturns(history);
  if (rets.length < 1) return null;
  let nav = 100;
  let peak = 100;
  let worst = 0;
  for (const r of rets) {
    nav *= 1 + r;
    if (nav > peak) peak = nav;
    const dd = (nav - peak) / peak;
    if (dd < worst) worst = dd;
  }
  return worst * 100;
}

export function evaluateEntry(avg: number, a: Analytics | undefined, q: Quote | undefined): { tone: "good" | "ok" | "bad" | "none"; text: string } {
  const hi = a?.hi52 ?? q?.y52h ?? null;
  const lo = a?.lo52 ?? q?.y52l ?? null;
  if (hi === null || lo === null || hi <= lo) return { tone: "none", text: "Entry check needs the 52-week range, which is not loaded yet" };
  const pos = (avg - lo) / (hi - lo);
  if (pos <= 0.35) return { tone: "good", text: "Lower third of 52-week range at entry" };
  if (pos <= 0.65) return { tone: "ok", text: "Middle third of 52-week range at entry" };
  return { tone: "bad", text: "Upper third of 52-week range at entry" };
}

export function exitAdvice(row: PortfolioRow, sig: Signal | null): { tone: "good" | "ok" | "bad"; text: string } {
  if (row.stopHit) return { tone: "bad", text: "Exit alert: price is below the 3.5% trailing stop." };
  if (sig && isSell(sig.verdict)) {
    return row.pnl > 0
      ? { tone: "bad", text: "Rule signal turned to sell — review profit protection." }
      : { tone: "bad", text: "Rule signal turned to sell — review downside risk." };
  }
  if (sig && isBuy(sig.verdict)) return { tone: "good", text: "Rule signal remains positive; trailing stop is active." };
  return { tone: "ok", text: "Hold and monitor. No rule-based exit trigger." };
}

export function protectionStatus(row: PortfolioRow): string {
  if (row.stopPrice > row.holding.avgPrice) return "Trailing stop sits above entry price (gains protected)";
  return "Trailing stop sits below entry cost (limits downside)";
}

export function portfolioBeta(rows: PortfolioRow[], an: Record<string, Analytics>): number | null {
  let weight = 0;
  let sum = 0;
  for (const r of rows) {
    const b = an[r.holding.symbol]?.beta;
    if (b === null || b === undefined) continue;
    sum += b * r.value;
    weight += r.value;
  }
  return weight > 0 ? sum / weight : null;
}

export function sizePosition(budget: number, price: number, stop: number, atr: number | null, volume: number): Sizing {
  const stopGap = Math.max(0, price - stop);
  const costPer = (price * COST_PCT) / 100;
  const bufferPer = atr !== null && atr > 0 ? 0.5 * atr : price * 0.005;
  const perShare = stopGap + costPer + bufferPer;
  let qty = perShare > 0 && budget > 0 ? Math.floor(budget / perShare) : 0;
  const warnings: string[] = [];
  let capped = false;
  if (volume > 0) {
    const cap = Math.floor(volume * 0.01);
    if (qty > cap) {
      qty = cap;
      capped = true;
      warnings.push("Limited to 1% of today's traded volume: this stock may be hard to exit in size.");
    }
  }
  if (atr !== null && atr > 0 && stopGap < atr) {
    warnings.push("The stop is closer than one average daily range, so normal movement may trigger it.");
  }
  return { qty, stopGap, costPer, bufferPer, perShare, maxLoss: qty * perShare, capped, warnings };
}

export function portfolioFromHistory(holdings: Holding[], analytics: Record<string, Analytics>): HistStats | null {
  const usable = holdings.filter((h) => (analytics[h.symbol]?.hist.length ?? 0) >= 20);
  if (usable.length === 0) return null;
  const perDay = usable.map((h) => {
    const m = new Map<string, number>();
    for (const [t, close] of analytics[h.symbol].hist) m.set(new Date((t + IST_OFFSET) * 1000).toISOString().slice(0, 10), close * h.qty);
    return m;
  });
  const common = [...perDay[0].keys()].filter((d) => perDay.every((m) => m.has(d))).sort();
  if (common.length < 20) return null;
  const values = common.map((d) => perDay.reduce((sum, m) => sum + (m.get(d) as number), 0));
  const rets: number[] = [];
  for (let i = 1; i < values.length; i++) if (values[i - 1] > 0) rets.push(values[i] / values[i - 1] - 1);
  let sharpe: number | null = null;
  let sortino: number | null = null;
  let vol: number | null = null;
  let var95: number | null = null;
  let cvar95: number | null = null;
  const rf = Math.pow(1 + RISK_FREE_ANNUAL, 1 / 252) - 1;
  if (rets.length >= 10) {
    const mean = rets.reduce((a, r) => a + r, 0) / rets.length;
    const sd = Math.sqrt(rets.reduce((a, r) => a + (r - mean) ** 2, 0) / (rets.length - 1));
    sharpe = sd > 0 ? ((mean - rf) / sd) * Math.sqrt(252) : null;
    vol = sd * Math.sqrt(252) * 100;
    const dd = Math.sqrt(rets.reduce((a, r) => a + Math.min(0, r - rf) ** 2, 0) / rets.length);
    sortino = dd > 0 ? ((mean - rf) / dd) * Math.sqrt(252) : null;
  }
  if (rets.length >= 30) {
    const sorted = [...rets].sort((a, b) => a - b);
    const k = Math.max(0, Math.floor(0.05 * sorted.length) - 1);
    const today = values[values.length - 1];
    var95 = Math.max(0, -sorted[k]) * today;
    const tail = sorted.slice(0, k + 1);
    cvar95 = Math.max(0, -(tail.reduce((a, r) => a + r, 0) / tail.length)) * today;
  }
  let nav = 1;
  let peak = 1;
  let worst = 0;
  for (const r of rets) {
    nav *= 1 + r;
    peak = Math.max(peak, nav);
    worst = Math.min(worst, (nav - peak) / peak);
  }
  const totalRet = values[values.length - 1] / values[0] - 1;
  const annRet = Math.pow(1 + totalRet, 252 / Math.max(1, rets.length)) - 1;
  const calmar = rets.length >= 40 && worst < -0.001 ? annRet / Math.abs(worst) : null;
  return {
    sharpe,
    sortino,
    calmar,
    vol,
    var95,
    cvar95,
    mdd: worst * 100,
    days: common.length,
    ret: (values[values.length - 1] / values[0] - 1) * 100,
    covered: usable.length,
    total: holdings.length,
  };
}

export const evidenceOf = (bt: Backtest | null): Evidence => {
  const b = bt?.buckets?.["ALL BUY"]?.["10"];
  if (!bt || !b || b.excess === null) return "pending";
  if (b.significant && b.excess > 0) return "edge";
  if (b.significant && b.excess < 0) return "negative";
  return "none";
};

export const EVIDENCE_LABEL: Record<Evidence, string> = {
  pending: "Evidence pending",
  edge: "Backtested edge",
  none: "No proven edge",
  negative: "Backtest negative",
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseUniverse(data: unknown): Stock[] {
  if (!Array.isArray(data)) return [];
  const seen = new Set<string>();
  const result: Stock[] = [];
  for (const value of data) {
    if (!isRecord(value)) continue;
    const symbol = typeof value.symbol === "string" ? value.symbol.toUpperCase() : "";
    const name = typeof value.name === "string" ? value.name.trim() : "";
    const sector = typeof value.sector === "string" ? value.sector.trim() : "";
    if (!/^[A-Z0-9&-]{1,20}\.NS$/.test(symbol) || !name || !sector || seen.has(symbol)) continue;
    seen.add(symbol);
    result.push({
      symbol,
      name,
      sector,
      latest_close: 0,
      pct_change: 0,
      trajectory_outlook: "Neutral",
      sentiment_score: 0,
    });
  }
  return result;
}

const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

export interface BackupFile {
  app: "marketmind" | "signaldesk" | "caveatemptor";
  version: 1;
  exportedAt: string;
  holdings: Holding[];
  history: HistoryPoint[];
  journal: JournalEntry[];
  watch: string[];
  custom: CustomStock[];
  riskBudget: number;
}

export function downloadBackup(b: BackupFile): void {
  const blob = new Blob([JSON.stringify(b, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `caveat-emptor-backup-${b.exportedAt.slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseBackup(text: string): { ok: true; data: BackupFile } | { ok: false; reason: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: "That file is not valid JSON." };
  }
  const o = raw as Partial<BackupFile> | null;
  if (!o || typeof o !== "object" || (o.app !== "marketmind" && o.app !== "signaldesk" && o.app !== "caveatemptor") || o.version !== 1) {
    return { ok: false, reason: "That is not a Caveat Emptor backup file." };
  }
  const sym = (s: unknown): s is string => typeof s === "string" && /^[A-Z0-9&-]{1,20}\.NS$/.test(s);
  const holdings = (Array.isArray(o.holdings) ? o.holdings : []).filter(
    (h): h is Holding => !!h && sym(h.symbol) && isNum(h.qty) && h.qty > 0 && isNum(h.avgPrice) && h.avgPrice > 0 && isNum(h.peak)
  );
  const history = (Array.isArray(o.history) ? o.history : []).filter(
    (p): p is HistoryPoint => !!p && typeof p.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.d) && isNum(p.v) && isNum(p.i)
  );
  const journal = (Array.isArray(o.journal) ? o.journal : []).filter(
    (j): j is JournalEntry =>
      !!j && isNum(j.t) && sym(j.symbol) && (j.side === "buy" || j.side === "sell") && isNum(j.qty) && j.qty > 0 && isNum(j.price) && j.price > 0
  );
  const watch = (Array.isArray(o.watch) ? o.watch : []).filter(sym);
  const custom = (Array.isArray(o.custom) ? o.custom : []).filter(
    (c): c is CustomStock => !!c && sym(c.symbol) && typeof c.name === "string"
  );
  const riskBudget = isNum(o.riskBudget) && o.riskBudget > 0 ? o.riskBudget : DEFAULT_RISK_BUDGET;
  return {
    ok: true,
    data: { app: "caveatemptor", version: 1, exportedAt: String(o.exportedAt ?? ""), holdings, history, journal: journal.slice(-500), watch, custom, riskBudget },
  };
}

const optNum = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);

export function parseBacktest(raw: unknown): Backtest | null {
  if (!isRecord(raw)) return null;
  if (!isRecord(raw.buckets) || !isRecord(raw.trades)) return null;

  const buckets: Record<string, Record<string, BtBucket>> = {};
  for (const [verdict, horizonsObj] of Object.entries(raw.buckets)) {
    if (!isRecord(horizonsObj)) continue;
    const hMap: Record<string, BtBucket> = {};
    for (const [horizon, bRaw] of Object.entries(horizonsObj)) {
      if (!isRecord(bRaw)) continue;
      hMap[horizon] = {
        n: isNum(bRaw.n) ? bRaw.n : 0,
        mean: optNum(bRaw.mean),
        median: optNum(bRaw.median),
        hit: optNum(bRaw.hit),
        excess: optNum(bRaw.excess),
        se: optNum(bRaw.se),
        days: isNum(bRaw.days) ? bRaw.days : Number(horizon) || 0,
        significant: Boolean(bRaw.significant),
      };
    }
    buckets[verdict] = hMap;
  }

  const tr = raw.trades;
  const trades: Backtest["trades"] = {
    n: isNum(tr.n) ? tr.n : 0,
    win_rate: optNum(tr.win_rate) ?? undefined,
    avg_net_return: optNum(tr.avg_net_return) ?? undefined,
    total_return_pct: optNum(tr.total_return_pct) ?? undefined,
    max_drawdown_pct: optNum(tr.max_drawdown_pct) ?? undefined,
    risk_reward: optNum(tr.risk_reward),
    stopped_pct: optNum(tr.stopped_pct) ?? undefined,
    target_pct: optNum(tr.target_pct) ?? undefined,
    timed_out_pct: optNum(tr.timed_out_pct) ?? undefined,
    cost_pct: optNum(tr.cost_pct) ?? undefined,
  };

  return {
    generated_at: typeof raw.generated_at === "string" ? raw.generated_at : "",
    stocks: isNum(raw.stocks) ? raw.stocks : 0,
    observations: isNum(raw.observations) ? raw.observations : 0,
    horizons: Array.isArray(raw.horizons) ? raw.horizons.filter(isNum) : [],
    baseline: isRecord(raw.baseline) ? (raw.baseline as Backtest["baseline"]) : {},
    buckets,
    execution_model: typeof raw.execution_model === "string" ? raw.execution_model : undefined,
    trades,
    verdict_text: typeof raw.verdict_text === "string" ? raw.verdict_text : "",
    caveats: Array.isArray(raw.caveats) ? raw.caveats.filter((c): c is string => typeof c === "string") : [],
  };
}
