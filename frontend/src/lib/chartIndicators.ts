export interface OhlcPoint {
  date?: string;
  open?: number;
  high?: number;
  low?: number;
  close: number;
}

export interface BollingerResult {
  upper: Array<number | null>;
  middle: Array<number | null>;
  lower: Array<number | null>;
}

export interface KeyLevel {
  price: number;
  kind: "support" | "resistance";
  touches: number;
}

/**
 * Computes 20-period (default) Simple Moving Average Bollinger Bands (±2 std dev).
 */
export function computeBollingerBands(
  closes: number[],
  period = 20,
  mult = 2,
): BollingerResult {
  const n = closes.length;
  const upper: Array<number | null> = new Array(n).fill(null);
  const middle: Array<number | null> = new Array(n).fill(null);
  const lower: Array<number | null> = new Array(n).fill(null);
  if (n < period || period < 2) return { upper, middle, lower };

  for (let i = period - 1; i < n; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += closes[j];
    const mean = sum / period;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = closes[j] - mean;
      sq += d * d;
    }
    const sd = Math.sqrt(sq / period);
    middle[i] = mean;
    upper[i] = mean + mult * sd;
    lower[i] = mean - mult * sd;
  }
  return { upper, middle, lower };
}

/**
 * Identifies historical support and resistance levels from swing highs/lows
 * clustered within 1x ATR (or 1.5% of last close when ATR is unavailable).
 * Filters out broken levels and returns up to 4 most-touched levels.
 */
export function computeKeyLevels(
  bars: OhlcPoint[],
  atr: number | null,
  maxLevels = 4,
): KeyLevel[] {
  if (bars.length < 7) return [];
  const lastClose = bars[bars.length - 1].close;
  if (!Number.isFinite(lastClose) || lastClose <= 0) return [];

  const band = atr && Number.isFinite(atr) && atr > 0 ? atr : lastClose * 0.015;
  const candidates: Array<{ price: number; kind: "support" | "resistance"; lastIdx: number }> = [];

  for (let i = 2; i < bars.length - 2; i++) {
    const hi = bars[i].high ?? bars[i].close;
    const lo = bars[i].low ?? bars[i].close;
    const hPrev1 = bars[i - 1].high ?? bars[i - 1].close;
    const hPrev2 = bars[i - 2].high ?? bars[i - 2].close;
    const hNext1 = bars[i + 1].high ?? bars[i + 1].close;
    const hNext2 = bars[i + 2].high ?? bars[i + 2].close;

    if (hi >= hPrev1 && hi >= hPrev2 && hi >= hNext1 && hi >= hNext2) {
      candidates.push({ price: hi, kind: "resistance", lastIdx: i });
    }

    const lPrev1 = bars[i - 1].low ?? bars[i - 1].close;
    const lPrev2 = bars[i - 2].low ?? bars[i - 2].close;
    const lNext1 = bars[i + 1].low ?? bars[i + 1].close;
    const lNext2 = bars[i + 2].low ?? bars[i + 2].close;

    if (lo <= lPrev1 && lo <= lPrev2 && lo <= lNext1 && lo <= lNext2) {
      candidates.push({ price: lo, kind: "support", lastIdx: i });
    }
  }

  if (candidates.length === 0) return [];

  // Cluster nearby swing points within `band`
  const clusters: Array<{ sum: number; count: number; lastIdx: number }> = [];
  for (const c of candidates) {
    let matched = false;
    for (const cl of clusters) {
      const mean = cl.sum / cl.count;
      if (Math.abs(c.price - mean) <= band) {
        cl.sum += c.price;
        cl.count += 1;
        if (c.lastIdx > cl.lastIdx) cl.lastIdx = c.lastIdx;
        matched = true;
        break;
      }
    }
    if (!matched) {
      clusters.push({ sum: c.price, count: 1, lastIdx: c.lastIdx });
    }
  }

  const levels: KeyLevel[] = [];
  for (const cl of clusters) {
    const levelPrice = cl.sum / cl.count;
    const kind: "support" | "resistance" = levelPrice >= lastClose ? "resistance" : "support";

    // Drop broken levels: if price closed decisively past the level on the wrong side
    // after the last swing point without holding
    let broken = false;
    for (let k = cl.lastIdx + 2; k < bars.length; k++) {
      const c = bars[k].close;
      if (kind === "support" && c < levelPrice - band * 0.75) {
        broken = true;
        break;
      }
      if (kind === "resistance" && c > levelPrice + band * 0.75) {
        broken = true;
        break;
      }
    }
    if (!broken && cl.count >= 1) {
      levels.push({ price: levelPrice, kind, touches: cl.count });
    }
  }

  return levels
    .sort((a, b) => b.touches - a.touches || Math.abs(a.price - lastClose) - Math.abs(b.price - lastClose))
    .slice(0, maxLevels);
}

/* ============================================================================
   Declarative Client-Side Indicator Registry (Alphave ChartPro-inspired)
   Pure TypeScript, zero extra dependencies.
   ============================================================================ */

export type IndicatorCategory =
  | "Moving Averages"
  | "Bands & Overlays"
  | "Volume & Volatility"
  | "Oscillators";

export interface IndicatorBar {
  time?: number;
  open?: number;
  high?: number;
  low?: number;
  close: number;
  volume?: number;
}

export interface IndicatorPlot {
  key: string;
  label: string;
  color: string;
  dash?: boolean;
}

export interface IndicatorDef {
  key: string;
  label: string;
  short: string;
  category: IndicatorCategory;
  kind: "overlay" | "pane";
  plots: IndicatorPlot[];
  compute: (bars: IndicatorBar[]) => Record<string, Array<number | null>>;
}

function smaArr(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < period || period < 1) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function emaArr(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < period || period < 1) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let ema = sum / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

function wmaArr(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < period || period < 1) return out;
  const denom = (period * (period + 1)) / 2;
  for (let i = period - 1; i < values.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) {
      sum += values[i - period + 1 + j] * (j + 1);
    }
    out[i] = sum / denom;
  }
  return out;
}

/**
 * Computes clean "WholeNumbers" round-number horizontal guide levels
 * inside the visible [min, max] price range (Alphave WholeNumbers primitive).
 */
export function computeWholeNumberLevels(minPrice: number, maxPrice: number, maxCount = 5): number[] {
  if (!Number.isFinite(minPrice) || !Number.isFinite(maxPrice) || maxPrice <= minPrice) return [];
  const span = maxPrice - minPrice;
  const rough = span / Math.max(2, maxCount);
  const mag = Math.pow(10, Math.floor(Math.log10(rough)));
  const candidates = [1, 2, 2.5, 5, 10].map((m) => m * mag);
  const step = candidates.find((c) => span / c <= maxCount) ?? candidates[candidates.length - 1];
  const start = Math.ceil(minPrice / step) * step;
  const out: number[] = [];
  for (let p = start; p < maxPrice; p += step) {
    if (p > minPrice + span * 0.04 && p < maxPrice - span * 0.04) {
      out.push(p);
    }
  }
  return out.slice(0, maxCount);
}

/** Computes session/cumulative VWAP across bars with volume. */
export function computeVwapSeries(bars: IndicatorBar[]): Array<number | null> {
  let cumPV = 0;
  let cumV = 0;
  return bars.map((b) => {
    const v = b.volume ?? 0;
    const tp = ((b.high ?? b.close) + (b.low ?? b.close) + b.close) / 3;
    if (v > 0 && Number.isFinite(tp)) {
      cumPV += tp * v;
      cumV += v;
    }
    return cumV > 0 ? cumPV / cumV : null;
  });
}

/** Computes Supertrend(10, 3) line. */
export function computeSupertrend(bars: IndicatorBar[], period = 10, mult = 3): { line: Array<number | null>; dir: number[] } {
  const n = bars.length;
  const line: Array<number | null> = new Array(n).fill(null);
  const dir: number[] = new Array(n).fill(1);
  if (n < period + 2) return { line, dir };

  const tr: number[] = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const h = bars[i].high ?? bars[i].close;
    const l = bars[i].low ?? bars[i].close;
    const prevC = i > 0 ? bars[i - 1].close : bars[i].close;
    tr[i] = Math.max(h - l, Math.abs(h - prevC), Math.abs(l - prevC));
  }
  const atr = smaArr(tr, period);
  let prevUpper = 0;
  let prevLower = 0;
  let prevDir = 1;

  for (let i = period; i < n; i++) {
    const a = atr[i];
    if (a == null) continue;
    const h = bars[i].high ?? bars[i].close;
    const l = bars[i].low ?? bars[i].close;
    const mid = (h + l) / 2;
    let upper = mid + mult * a;
    let lower = mid - mult * a;
    if (i > period) {
      if (lower > prevLower || bars[i - 1].close < prevLower) {
        // keep lower
      } else {
        lower = prevLower;
      }
      if (upper < prevUpper || bars[i - 1].close > prevUpper) {
        // keep upper
      } else {
        upper = prevUpper;
      }
    }
    const curDir = bars[i].close > prevUpper && i > period ? 1 : bars[i].close < prevLower && i > period ? -1 : prevDir;
    dir[i] = curDir;
    line[i] = curDir === 1 ? lower : upper;
    prevUpper = upper;
    prevLower = lower;
    prevDir = curDir;
  }
  return { line, dir };
}

/** Curated high-signal overlay studies exposed via the declarative registry. */
export const INDICATOR_REGISTRY: IndicatorDef[] = [
  {
    key: "ema9",
    label: "Exponential MA (9)",
    short: "EMA 9",
    category: "Moving Averages",
    kind: "overlay",
    plots: [{ key: "line", label: "EMA 9", color: "#38bdf8" }],
    compute: (bars) => ({ line: emaArr(bars.map((b) => b.close), 9) }),
  },
  {
    key: "ema21",
    label: "Exponential MA (21)",
    short: "EMA 21",
    category: "Moving Averages",
    kind: "overlay",
    plots: [{ key: "line", label: "EMA 21", color: "#e5c158" }],
    compute: (bars) => ({ line: emaArr(bars.map((b) => b.close), 21) }),
  },
  {
    key: "wma20",
    label: "Weighted MA (20)",
    short: "WMA 20",
    category: "Moving Averages",
    kind: "overlay",
    plots: [{ key: "line", label: "WMA 20", color: "#a78bfa", dash: true }],
    compute: (bars) => ({ line: wmaArr(bars.map((b) => b.close), 20) }),
  },
  {
    key: "vwap",
    label: "Cumulative VWAP",
    short: "VWAP",
    category: "Volume & Volatility",
    kind: "overlay",
    plots: [{ key: "line", label: "VWAP", color: "#f59e0b" }],
    compute: (bars) => ({ line: computeVwapSeries(bars) }),
  },
  {
    key: "supertrend",
    label: "Supertrend (10, 3)",
    short: "Supertrend",
    category: "Bands & Overlays",
    kind: "overlay",
    plots: [{ key: "line", label: "ST", color: "#26a69a" }],
    compute: (bars) => ({ line: computeSupertrend(bars, 10, 3).line }),
  },
];

export const INDICATOR_BY_KEY = Object.fromEntries(
  INDICATOR_REGISTRY.map((d) => [d.key, d]),
) as Record<string, IndicatorDef>;
