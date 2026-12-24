import type { Analytics, Row } from "../types/market";

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * Institutional-style composite Momentum Score (0–100).
 * Inspired by NIFTY 500 Momentum 50 / Carhart risk-adjusted momentum:
 *   - 35%: Risk-adjusted multi-horizon return (6M & 30D return / annualized volatility)
 *   - 20%: 52-week high proximity (George & Hwang 52W-high factor)
 *   - 20%: Trend alignment (price vs SMA20 & SMA50, plus SMA20 >= SMA50)
 *   - 15%: Momentum oscillator health (RSI 14 sweet-spot + MACD histogram sign)
 *   - 10%: Volume-confirmed session impulse (daily % scaled by capped volRatio)
 *
 * Weights renormalize automatically across available factors so symbols with
 * shorter history still receive a consistent 0–100 score.
 */
export function computeCompositeMomentum(
  row: Row,
  ana?: Analytics | null,
  volRatio?: number | null,
): number | null {
  const price = row.price;
  if (!(price > 0) || !Number.isFinite(price)) return null;

  let weightedSum = 0;
  let totalWeight = 0;
  const add = (score: number, weight: number) => {
    weightedSum += clamp(score, 0, 100) * weight;
    totalWeight += weight;
  };

  // 1. Risk-adjusted multi-horizon return (35%)
  const r6 = ana?.ret6 ?? null;
  const r30 = ana?.ret30 ?? row.quote?.c30 ?? null;
  const annVol = ana?.vol != null && ana.vol > 5 ? ana.vol : null;
  if (r6 != null && Number.isFinite(r6)) {
    // Volatility-adjusted 6M return (~Sharpe proxy); falls back to raw 6M return if vol missing
    const adj = annVol != null ? (r6 / (annVol * Math.SQRT1_2)) : (r6 / 35);
    add(50 + adj * 28, r30 != null ? 22 : 35);
  }
  if (r30 != null && Number.isFinite(r30)) {
    const adj30 = annVol != null ? (r30 / (annVol / Math.sqrt(12))) : (r30 / 12);
    add(50 + adj30 * 22, r6 != null ? 13 : 35);
  }

  // 2. 52-week high proximity (20%)
  const hi52 = ana?.hi52 ?? row.quote?.y52h ?? null;
  if (hi52 != null && hi52 > 0) {
    const distPct = Math.max(0, ((hi52 - price) / hi52) * 100);
    // 0% below high -> 100; 40%+ below high -> 0
    add(100 - distPct * 2.5, 20);
  }

  // 3. Moving-average trend structure (20%)
  const s20 = ana?.sma20 ?? null;
  const s50 = ana?.sma50 ?? null;
  if (s20 != null && s20 > 0 && s50 != null && s50 > 0) {
    let trend = 0;
    if (price > s20) trend += 35;
    if (price > s50) trend += 35;
    if (s20 >= s50) trend += 30;
    add(trend, 20);
  } else if (s20 != null && s20 > 0) {
    add(price > s20 ? 80 : 20, 20);
  } else if (s50 != null && s50 > 0) {
    add(price > s50 ? 80 : 20, 20);
  }

  // 4. RSI(14) & MACD histogram health (15%)
  const rsi = ana?.rsi ?? null;
  const mh = ana?.macdHist ?? null;
  if (rsi != null && Number.isFinite(rsi)) {
    // Rewards healthy trend momentum (55-75); gently trims extreme exhaustion (>82)
    let rsiScore = clamp(((rsi - 30) / 45) * 100, 0, 100);
    if (rsi > 82) rsiScore = Math.max(60, 100 - (rsi - 82) * 2.5);
    add(rsiScore, mh != null ? 10 : 15);
  }
  if (mh != null && Number.isFinite(mh)) {
    // Normalize MACD histogram relative to price (%)
    const mhPct = (mh / price) * 100;
    add(50 + mhPct * 40, rsi != null ? 5 : 15);
  }

  // 5. Volume-confirmed session impulse (10%)
  if (row.pct != null && Number.isFinite(row.pct)) {
    const vr = volRatio != null && Number.isFinite(volRatio) ? clamp(volRatio, 0.5, 2.5) : 1;
    const impulse = row.pct * Math.sqrt(vr);
    add(50 + impulse * 8, 10);
  }

  if (totalWeight <= 0) return null;
  return Number((weightedSum / totalWeight).toFixed(1));
}
