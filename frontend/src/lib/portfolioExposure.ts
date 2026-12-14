import type { PortfolioRow } from "../types/market";

export interface SectorExposure {
  sector: string;
  value: number;
  weightPct: number;
  count: number;
}

export interface PortfolioExposureSummary {
  sectors: SectorExposure[];
  topStockSymbol: string | null;
  topStockWeightPct: number;
  top3WeightPct: number;
  hhi: number;
  diversificationLabel: "Diversified" | "Moderate" | "Concentrated";
}

export function computePortfolioExposure(
  rows: PortfolioRow[],
  totalValue: number,
): PortfolioExposureSummary {
  if (rows.length === 0 || totalValue <= 0) {
    return {
      sectors: [],
      topStockSymbol: null,
      topStockWeightPct: 0,
      top3WeightPct: 0,
      hhi: 0,
      diversificationLabel: "Concentrated",
    };
  }

  const sectorMap = new Map<string, { value: number; count: number }>();
  const weights: Array<{ symbol: string; weightPct: number }> = [];

  for (const r of rows) {
    const val = Math.max(0, r.value);
    const weightPct = (val / totalValue) * 100;
    weights.push({ symbol: r.holding.symbol, weightPct });
    const sec = r.stock?.sector || "Other";
    const cur = sectorMap.get(sec);
    if (cur) {
      cur.value += val;
      cur.count += 1;
    } else {
      sectorMap.set(sec, { value: val, count: 1 });
    }
  }

  weights.sort((a, b) => b.weightPct - a.weightPct);
  const topStockSymbol = weights[0]?.symbol ?? null;
  const topStockWeightPct = weights[0]?.weightPct ?? 0;
  const top3WeightPct = weights.slice(0, 3).reduce((acc, w) => acc + w.weightPct, 0);

  // Herfindahl-Hirschman Index (0..10000 scale)
  const hhi = weights.reduce((acc, w) => acc + w.weightPct * w.weightPct, 0);
  const diversificationLabel: PortfolioExposureSummary["diversificationLabel"] =
    hhi <= 1500 && rows.length >= 5
      ? "Diversified"
      : hhi <= 3000 && rows.length >= 3
        ? "Moderate"
        : "Concentrated";

  const sectors: SectorExposure[] = Array.from(sectorMap.entries())
    .map(([sector, d]) => ({
      sector,
      value: d.value,
      weightPct: (d.value / totalValue) * 100,
      count: d.count,
    }))
    .sort((a, b) => b.weightPct - a.weightPct);

  return {
    sectors,
    topStockSymbol,
    topStockWeightPct,
    top3WeightPct,
    hhi,
    diversificationLabel,
  };
}
