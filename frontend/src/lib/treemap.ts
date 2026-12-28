export interface TreemapInput {
  id: string;
  value: number;
}

export interface TreemapRect<T extends TreemapInput = TreemapInput> {
  item: T;
  x: number;
  y: number;
  w: number;
  h: number;
}

function worstAspectRatio(rowAreas: number[], sideLen: number): number {
  if (rowAreas.length === 0 || sideLen <= 0) return Infinity;
  let sum = 0;
  let minA = Infinity;
  let maxA = 0;
  for (const a of rowAreas) {
    sum += a;
    if (a < minA) minA = a;
    if (a > maxA) maxA = a;
  }
  if (sum <= 0 || minA <= 0) return Infinity;
  const s2 = sum * sum;
  const w2 = sideLen * sideLen;
  return Math.max((w2 * maxA) / s2, s2 / (w2 * minA));
}

/**
 * Bruls-Huizing-van Wijk squarified treemap layout.
 * Returns exact non-overlapping rectangles inside (x0, y0, width, height).
 */
export function squarify<T extends TreemapInput>(
  items: T[],
  width: number,
  height: number,
  x0 = 0,
  y0 = 0,
): TreemapRect<T>[] {
  if (items.length === 0 || width <= 0 || height <= 0) return [];

  const positive = items
    .map((item) => ({ item, value: Number.isFinite(item.value) && item.value > 0 ? item.value : 0.0001 }))
    .sort((a, b) => b.value - a.value);

  const totalValue = positive.reduce((s, x) => s + x.value, 0);
  if (totalValue <= 0) return [];

  const totalArea = width * height;
  const scaled = positive.map((p) => ({
    item: p.item,
    area: (p.value / totalValue) * totalArea,
  }));

  const out: TreemapRect<T>[] = [];
  let rx = x0;
  let ry = y0;
  let rw = width;
  let rh = height;
  let idx = 0;

  while (idx < scaled.length) {
    const horizontalStrip = rw >= rh;
    const shortSide = horizontalStrip ? rh : rw;
    const row: typeof scaled = [];
    const rowAreas: number[] = [];

    while (idx < scaled.length) {
      const next = scaled[idx];
      const candidateAreas = [...rowAreas, next.area];
      if (row.length === 0 || worstAspectRatio(candidateAreas, shortSide) <= worstAspectRatio(rowAreas, shortSide)) {
        row.push(next);
        rowAreas.push(next.area);
        idx += 1;
      } else {
        break;
      }
    }

    const rowSum = rowAreas.reduce((s, a) => s + a, 0);
    if (horizontalStrip) {
      const stripW = shortSide > 0 ? rowSum / shortSide : 0;
      let curY = ry;
      for (let i = 0; i < row.length; i++) {
        const tileH = i === row.length - 1 ? ry + rh - curY : stripW > 0 ? row[i].area / stripW : 0;
        out.push({ item: row[i].item, x: rx, y: curY, w: Math.max(0, stripW), h: Math.max(0, tileH) });
        curY += tileH;
      }
      rx += stripW;
      rw = Math.max(0, rw - stripW);
    } else {
      const stripH = shortSide > 0 ? rowSum / shortSide : 0;
      let curX = rx;
      for (let i = 0; i < row.length; i++) {
        const tileW = i === row.length - 1 ? rx + rw - curX : stripH > 0 ? row[i].area / stripH : 0;
        out.push({ item: row[i].item, x: curX, y: ry, w: Math.max(0, tileW), h: Math.max(0, stripH) });
        curX += tileW;
      }
      ry += stripH;
      rh = Math.max(0, rh - stripH);
    }
  }

  return out;
}

export type HeatmapColorMode = "day" | "vol" | "pos52";
export type HeatmapSizeMode = "equal" | "value" | "rank";

export interface TileLod {
  markSize: number;
  markGap: number;
  markFont: number;
  showTicker: boolean;
  showMini: boolean;
  miniLabel: string;
  showMetric: boolean;
  showPrice: boolean;
  showCompany: boolean;
  symPx: number;
  metricPx: number;
  pricePx: number;
}

/**
 * Dynamic per-tile level-of-detail calculator inspired by Alphave's fitTile().
 * Scales circular brand medallions down cleanly so nearly ALL visible tiles carry a logo.
 */
export function fitTile(w: number, h: number, sym: string): TileLod {
  const len = sym.length;
  const minDim = Math.min(w, h);
  const showTicker = h >= 18 && (w >= 48 || (len <= 6 && w >= 38) || (len <= 4 && w >= 28));
  const showMetric = w >= 42 && h >= 32;
  const showPrice = w >= 78 && h >= 62;
  const showCompany = w >= 122 && h >= 92;

  // Aggressive medallion scaling (Alphave style): show a logo on almost every tile!
  let markSize = 0;
  if (showTicker && h >= 50 && w >= 44) {
    markSize = Math.min(36, Math.max(18, Math.round(minDim * 0.30)));
  } else if (showTicker && h >= 34 && w >= 34) {
    markSize = Math.min(18, Math.max(13, Math.round(h * 0.32)));
  } else if (w >= 20 && h >= 18 && !showTicker) {
    // Small tiles get a crisp centered logo medallion instead of blank color!
    markSize = Math.min(22, Math.max(12, Math.round(minDim * 0.68)));
  }

  const showMini = !showTicker && markSize === 0 && w >= 14 && h >= 11;
  const miniLabel = w >= 22 && h >= 13 ? sym.slice(0, 2) : sym.slice(0, 1);
  const markGap = markSize >= 24 ? 3 : 2;
  const markFont = Math.max(6.5, Math.round(markSize * 0.42));

  const symPx = minDim >= 110 ? 15 : minDim >= 76 ? 13 : w < 44 ? 8.5 : w < 64 ? 10 : 11.5;
  const metricPx = minDim >= 110 ? 12.5 : minDim >= 76 ? 11 : 10;
  const pricePx = minDim >= 110 ? 11 : 10;

  return {
    markSize,
    markGap,
    markFont,
    showTicker,
    showMini,
    miniLabel,
    showMetric,
    showPrice,
    showCompany,
    symPx,
    metricPx,
    pricePx,
  };
}

/**
 * 11-step diverging ramp for day % (hm-d5..hm-d1, hm-flat, hm-u1..hm-u5),
 * 6-step sequential blue ramp for volume ratio (hm-v0..hm-v5),
 * and 11-step ramp for 52W range position.
 */
export function heatmapStepClass(
  mode: HeatmapColorMode,
  opts: { pct: number; hasQuote: boolean; volRatio?: number | null; pos52?: number | null },
): string {
  if (!opts.hasQuote) return "hm-none";
  if (mode === "day") {
    const p = opts.pct;
    if (Math.abs(p) < 0.05) return "hm-flat";
    if (p <= -5) return "hm-d5";
    if (p <= -3) return "hm-d4";
    if (p <= -1.8) return "hm-d3";
    if (p <= -0.9) return "hm-d2";
    if (p <= -0.25) return "hm-d1";
    if (p < 0.25) return "hm-flat";
    if (p < 0.9) return "hm-u1";
    if (p < 1.8) return "hm-u2";
    if (p < 3) return "hm-u3";
    if (p < 5) return "hm-u4";
    return "hm-u5";
  }
  if (mode === "vol") {
    const r = opts.volRatio;
    if (r == null || !Number.isFinite(r) || r <= 0) return "hm-none";
    if (r >= 4.0) return "hm-v5";
    if (r >= 2.5) return "hm-v4";
    if (r >= 1.75) return "hm-v3";
    if (r >= 1.2) return "hm-v2";
    if (r >= 0.75) return "hm-v1";
    return "hm-v0";
  }
  const pos = opts.pos52;
  if (pos == null || !Number.isFinite(pos)) return "hm-none";
  if (pos >= 92) return "hm-u5";
  if (pos >= 80) return "hm-u4";
  if (pos >= 68) return "hm-u3";
  if (pos >= 56) return "hm-u2";
  if (pos >= 48) return "hm-u1";
  if (pos >= 40) return "hm-flat";
  if (pos >= 30) return "hm-d1";
  if (pos >= 20) return "hm-d2";
  if (pos >= 10) return "hm-d3";
  if (pos >= 4) return "hm-d4";
  return "hm-d5";
}

export function slugifySector(name: string): string {
  return name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
