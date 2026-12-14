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
export type HeatmapSizeMode = "equal" | "value";

export function heatmapStepClass(
  mode: HeatmapColorMode,
  opts: { pct: number; hasQuote: boolean; volRatio?: number | null; pos52?: number | null },
): string {
  if (!opts.hasQuote) return "hm-none";
  if (mode === "day") {
    const p = opts.pct;
    if (Math.abs(p) < 0.005) return "hm-flat";
    if (p <= -3) return "hm-d3";
    if (p <= -1.5) return "hm-d2";
    if (p <= -0.5) return "hm-d1";
    if (p < 0.5) return "hm-flat";
    if (p < 1.5) return "hm-u1";
    if (p < 3) return "hm-u2";
    return "hm-u3";
  }
  if (mode === "vol") {
    const r = opts.volRatio;
    if (r == null || !Number.isFinite(r) || r <= 0) return "hm-none";
    if (r >= 3) return "hm-u3";
    if (r >= 2) return "hm-u2";
    if (r >= 1.3) return "hm-u1";
    if (r >= 0.8) return "hm-flat";
    if (r >= 0.5) return "hm-d1";
    return "hm-d2";
  }
  const pos = opts.pos52;
  if (pos == null || !Number.isFinite(pos)) return "hm-none";
  if (pos >= 85) return "hm-u3";
  if (pos >= 65) return "hm-u2";
  if (pos >= 50) return "hm-u1";
  if (pos >= 35) return "hm-flat";
  if (pos >= 15) return "hm-d1";
  return "hm-d2";
}

export function slugifySector(name: string): string {
  return name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
