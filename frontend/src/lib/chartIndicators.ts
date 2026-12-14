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
