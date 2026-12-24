import type { Analytics, Row } from "../types/market";
import { computeCompositeMomentum } from "./momentum";

export type TopMoverTab = "momentum" | "gainers" | "losers" | "volume" | "near52h" | "near52l";

export interface TopMoverEntry {
  row: Row;
  volRatio: number | null;
  momentumScore: number | null;
  dist52H: number | null; // % below 52W high (0 = at high)
  dist52L: number | null; // % above 52W low (0 = at low)
  reasons: string[];
}

export function computeTopMovers(
  rows: Row[],
  analytics: Record<string, Analytics>,
  sectorAvgMap: Map<string, number>,
): TopMoverEntry[] {
  const out: TopMoverEntry[] = [];
  for (const r of rows) {
    if (!r.quote || !(r.price > 0)) continue;
    const ana = analytics[r.stock.symbol];
    const vol = r.quote.volume ?? 0;
    const avgVol = ana?.avgVol20 ?? null;
    const volRatio = vol > 0 && avgVol != null && avgVol > 0 ? vol / avgVol : null;
    const momentumScore = computeCompositeMomentum(r, ana, volRatio);
    const hi52 = ana?.hi52 ?? r.quote.y52h ?? null;
    const lo52 = ana?.lo52 ?? r.quote.y52l ?? null;
    const dist52H = hi52 && hi52 > 0 ? ((hi52 - r.price) / hi52) * 100 : null;
    const dist52L = lo52 && lo52 > 0 ? ((r.price - lo52) / lo52) * 100 : null;

    const reasons: string[] = [];
    if (volRatio !== null && volRatio >= 1.5) {
      reasons.push(`${volRatio.toFixed(1)}× 20D vol`);
    }
    if (dist52H !== null && dist52H <= 5 && dist52H >= -0.5) {
      reasons.push(`Within ${Math.max(0, dist52H).toFixed(1)}% of 52W H`);
    } else if (dist52L !== null && dist52L <= 5 && dist52L >= -0.5) {
      reasons.push(`Within ${Math.max(0, dist52L).toFixed(1)}% of 52W L`);
    }
    if (ana?.sma20 && ana?.sma50) {
      if (r.price > ana.sma20 && r.price > ana.sma50) reasons.push("Above SMA20/50");
      else if (r.price < ana.sma20 && r.price < ana.sma50) reasons.push("Below SMA20/50");
    }
    const secAvg = sectorAvgMap.get(r.stock.sector);
    if (secAvg !== undefined) {
      const rel = r.pct - secAvg;
      if (Math.abs(rel) >= 1.5 && reasons.length < 3) {
        reasons.push(`${rel >= 0 ? "+" : "−"}${Math.abs(rel).toFixed(1)}% vs sec`);
      }
    }
    if (ana?.rsi != null && (ana.rsi >= 70 || ana.rsi <= 30) && reasons.length < 3) {
      reasons.push(`RSI ${ana.rsi.toFixed(0)}`);
    }

    out.push({
      row: r,
      volRatio,
      momentumScore,
      dist52H,
      dist52L,
      reasons: reasons.slice(0, 3),
    });
  }
  return out;
}

export function sortTopMovers(entries: TopMoverEntry[], tab: TopMoverTab): TopMoverEntry[] {
  if (tab === "momentum") {
    return entries
      .slice()
      .sort((a, b) => (b.momentumScore ?? -999) - (a.momentumScore ?? -999));
  }
  if (tab === "gainers") {
    return entries
      .filter((e) => e.row.pct > 0)
      .sort((a, b) => b.row.pct - a.row.pct);
  }
  if (tab === "losers") {
    return entries
      .filter((e) => e.row.pct < 0)
      .sort((a, b) => a.row.pct - b.row.pct);
  }
  if (tab === "volume") {
    return entries
      .filter((e) => e.volRatio !== null)
      .sort((a, b) => (b.volRatio ?? 0) - (a.volRatio ?? 0));
  }
  if (tab === "near52h") {
    return entries
      .filter((e) => e.dist52H !== null && e.dist52H <= 8)
      .sort((a, b) => (a.dist52H ?? 999) - (b.dist52H ?? 999));
  }
  return entries
    .filter((e) => e.dist52L !== null && e.dist52L <= 8)
    .sort((a, b) => (a.dist52L ?? 999) - (b.dist52L ?? 999));
}
