import type { Analytics, Row } from "../types/market";

export interface FootprintRow {
  row: Row;
  volRatio: number;
  turnoverCr: number;
  closePos: number; // 0 = closed at day low, 1 = closed at day high
  flowScore: number; // positive = accumulation footprint, negative = distribution
}

export interface SectorTurnoverRow {
  sector: string;
  advTurnoverCr: number;
  decTurnoverCr: number;
  netTurnoverCr: number;
  totalTurnoverCr: number;
  shareUpPct: number;
}

/**
 * Real-time / EOD Institutional Volume Footprint derived from live NIFTY 500 quotes.
 * Uses relative volume (vs 20D avg), Rupee turnover (₹ Cr), and intraday closing position
 * (Accumulation = heavy volume closing near session high; Distribution = heavy volume near low).
 * Honest proxy — does NOT claim to know exact client/FII identity.
 */
export function computeSmartMoneyFootprint(
  rows: Row[],
  analytics: Record<string, Analytics>,
): {
  accumulation: FootprintRow[];
  distribution: FootprintRow[];
  sectorFlow: SectorTurnoverRow[];
} {
  const scored: FootprintRow[] = [];
  const secMap = new Map<string, { adv: number; dec: number }>();

  for (const r of rows) {
    const q = r.quote;
    if (!q || !(r.price > 0) || !(q.volume > 0)) continue;

    const turnoverCr = (r.price * q.volume) / 1e7; // ₹ Cr
    const sec = r.stock.sector || "Other";
    const bucket = secMap.get(sec) ?? { adv: 0, dec: 0 };
    if ((r.pct ?? 0) >= 0) bucket.adv += turnoverCr;
    else bucket.dec += turnoverCr;
    secMap.set(sec, bucket);

    const avgVol = analytics[r.stock.symbol]?.avgVol20 ?? 0;
    const volRatio = avgVol > 0 ? q.volume / avgVol : 1;
    const span = q.high > q.low ? q.high - q.low : 0;
    const closePos = span > 0 ? Math.min(1, Math.max(0, (r.price - q.low) / span)) : 0.5;
    // Accumulation/Distribution impulse weighted by volume surge (capped to prevent outlier distortion)
    const clampedVr = Math.min(volRatio, 6);
    const directional = (closePos - 0.5) * 2; // -1..+1
    const pctBias = Math.max(-1, Math.min(1, (r.pct ?? 0) / 4));
    const flowScore = (directional * 0.55 + pctBias * 0.45) * clampedVr;

    scored.push({
      row: r,
      volRatio,
      turnoverCr,
      closePos,
      flowScore,
    });
  }

  const accumulation = scored
    .filter((s) => s.flowScore > 0.35 && s.turnoverCr >= 5)
    .sort((a, b) => b.flowScore - a.flowScore)
    .slice(0, 6);

  const distribution = scored
    .filter((s) => s.flowScore < -0.35 && s.turnoverCr >= 5)
    .sort((a, b) => a.flowScore - b.flowScore)
    .slice(0, 6);

  const sectorFlow: SectorTurnoverRow[] = Array.from(secMap.entries())
    .map(([sector, v]) => {
      const total = v.adv + v.dec;
      return {
        sector,
        advTurnoverCr: v.adv,
        decTurnoverCr: v.dec,
        netTurnoverCr: v.adv - v.dec,
        totalTurnoverCr: total,
        shareUpPct: total > 0 ? (v.adv / total) * 100 : 50,
      };
    })
    .sort((a, b) => Math.abs(b.netTurnoverCr) - Math.abs(a.netTurnoverCr))
    .slice(0, 8);

  return { accumulation, distribution, sectorFlow };
}
