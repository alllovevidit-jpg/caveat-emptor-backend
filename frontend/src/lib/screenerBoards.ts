import type { Analytics, Row } from "../types/market";

function slugifySector(name: string): string {
  return name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export type ScreenerBoard = "all" | "momentum" | "volume" | "rs" | "rotation";

export function parseScreenerBoard(seg?: string | null): ScreenerBoard {
  const s = (seg || "").trim().toLowerCase();
  if (s === "momentum") return "momentum";
  if (s === "volume" || s === "volume-anomaly") return "volume";
  if (s === "rs" || s === "relative-strength") return "rs";
  if (s === "rotation") return "rotation";
  return "all";
}

export interface ScreenerEntry {
  row: Row;
  sectorName: string;
  sectorSlug: string;
  volRatio: number | null;
  momentumScore: number | null;
  rsScore: number | null;
  rsi: number | null;
}

export interface RotationRow {
  sectorName: string;
  sectorSlug: string;
  count: number;
  up: number;
  down: number;
  avgPct: number | null;
  avgRsi: number | null;
  status: "Advancing" | "Declining" | "Mixed";
  best: Row | null;
  worst: Row | null;
}

export function computeSectorAverages(rows: Row[]): Map<string, number> {
  const sums = new Map<string, { sum: number; n: number }>();
  for (const r of rows) {
    if (r.pct == null || !Number.isFinite(r.pct)) continue;
    const sec = r.stock.sector || "Other";
    const cur = sums.get(sec);
    if (cur) {
      cur.sum += r.pct;
      cur.n += 1;
    } else {
      sums.set(sec, { sum: r.pct, n: 1 });
    }
  }
  const out = new Map<string, number>();
  for (const [sec, v] of sums.entries()) {
    if (v.n > 0) out.set(sec, v.sum / v.n);
  }
  return out;
}

export function computeScreenerEntries(
  rows: Row[],
  analytics: Record<string, Analytics>,
  sectorAvgs?: Map<string, number>,
): ScreenerEntry[] {
  const avgs = sectorAvgs ?? computeSectorAverages(rows);
  return rows.map((row) => {
    const sectorName = row.stock.sector || "Other";
    const a = analytics[row.stock.symbol];
    const vol = row.quote?.volume;
    const volRatio =
      vol != null && vol > 0 && a?.avgVol20 != null && a.avgVol20 > 0
        ? vol / a.avgVol20
        : null;
    const momentumScore =
      row.pct != null && Number.isFinite(row.pct)
        ? row.pct * Math.min(Math.max(volRatio ?? 1, 0.2), 5)
        : null;
    const secAvg = avgs.get(sectorName);
    const rsScore =
      row.pct != null && secAvg != null && Number.isFinite(row.pct)
        ? row.pct - secAvg
        : null;
    return {
      row,
      sectorName,
      sectorSlug: slugifySector(sectorName),
      volRatio,
      momentumScore,
      rsScore,
      rsi: a?.rsi ?? null,
    };
  });
}

export function computeRotationRows(
  rows: Row[],
  analytics: Record<string, Analytics>,
): RotationRow[] {
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const sec = r.stock.sector || "Other";
    const list = groups.get(sec);
    if (list) list.push(r);
    else groups.set(sec, [r]);
  }
  const out: RotationRow[] = [];
  for (const [sectorName, list] of groups.entries()) {
    let up = 0;
    let down = 0;
    let sumPct = 0;
    let pctN = 0;
    let sumRsi = 0;
    let rsiN = 0;
    let best: Row | null = null;
    let worst: Row | null = null;
    for (const r of list) {
      if (r.pct != null && Number.isFinite(r.pct)) {
        sumPct += r.pct;
        pctN += 1;
        if (r.pct > 0.005) up += 1;
        else if (r.pct < -0.005) down += 1;
        if (!best || r.pct > (best.pct ?? -Infinity)) best = r;
        if (!worst || r.pct < (worst.pct ?? Infinity)) worst = r;
      }
      const rsi = analytics[r.stock.symbol]?.rsi;
      if (rsi != null && Number.isFinite(rsi)) {
        sumRsi += rsi;
        rsiN += 1;
      }
    }
    const avgPct = pctN > 0 ? sumPct / pctN : null;
    const avgRsi = rsiN > 0 ? sumRsi / rsiN : null;
    const advRatio = pctN > 0 ? up / pctN : 0.5;
    const status: RotationRow["status"] =
      avgPct != null && avgPct > 0.25 && advRatio >= 0.55
        ? "Advancing"
        : avgPct != null && avgPct < -0.25 && advRatio <= 0.45
          ? "Declining"
          : "Mixed";
    out.push({
      sectorName,
      sectorSlug: slugifySector(sectorName),
      count: list.length,
      up,
      down,
      avgPct,
      avgRsi,
      status,
      best,
      worst,
    });
  }
  return out.sort((a, b) => (b.avgPct ?? -999) - (a.avgPct ?? -999));
}
