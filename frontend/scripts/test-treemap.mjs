import assert from "node:assert/strict";
import { heatmapStepClass, slugifySector, squarify } from "../src/lib/treemap.ts";

// 1. Empty and zero-area guards
assert.deepEqual(squarify([], 1000, 600), []);
assert.deepEqual(squarify([{ id: "A", value: 10 }], 0, 600), []);

// 2. Single item fills container
const single = squarify([{ id: "A", value: 50 }], 800, 400, 10, 20);
assert.equal(single.length, 1);
assert.deepEqual(single[0], { item: { id: "A", value: 50 }, x: 10, y: 20, w: 800, h: 400 });

// 3. Multiple items partition total area without overlap or out-of-bounds
const items = [
  { id: "RELIANCE", value: 100 },
  { id: "TCS", value: 60 },
  { id: "HDFCBANK", value: 40 },
  { id: "INFY", value: 25 },
  { id: "ITC", value: 15 },
  { id: "SBIN", value: 10 },
];
const W = 1000;
const H = 600;
const rects = squarify(items, W, H, 0, 0);
assert.equal(rects.length, items.length);

let totalArea = 0;
for (const r of rects) {
  assert.ok(r.x >= -1e-6 && r.y >= -1e-6, `x/y non-negative for ${r.item.id}`);
  assert.ok(r.w > 0 && r.h > 0, `positive dims for ${r.item.id}`);
  assert.ok(r.x + r.w <= W + 1e-4 && r.y + r.h <= H + 1e-4, `within bounds for ${r.item.id}`);
  totalArea += r.w * r.h;
}
assert.ok(Math.abs(totalArea - W * H) < 1e-2, `total area ${totalArea} == ${W * H}`);

// Verify pairwise non-overlap
for (let i = 0; i < rects.length; i++) {
  for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i];
    const b = rects[j];
    const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    assert.ok(overlapX <= 1e-4 || overlapY <= 1e-4, `${a.item.id} overlaps ${b.item.id}`);
  }
}

// 4. Discrete color step classes
assert.equal(heatmapStepClass("day", { pct: 0, hasQuote: false }), "hm-none");
assert.equal(heatmapStepClass("day", { pct: -3.5, hasQuote: true }), "hm-d3");
assert.equal(heatmapStepClass("day", { pct: -1.5, hasQuote: true }), "hm-d2");
assert.equal(heatmapStepClass("day", { pct: -0.7, hasQuote: true }), "hm-d1");
assert.equal(heatmapStepClass("day", { pct: 0.2, hasQuote: true }), "hm-flat");
assert.equal(heatmapStepClass("day", { pct: 0.7, hasQuote: true }), "hm-u1");
assert.equal(heatmapStepClass("day", { pct: 2.1, hasQuote: true }), "hm-u2");
assert.equal(heatmapStepClass("day", { pct: 4.0, hasQuote: true }), "hm-u3");

assert.equal(heatmapStepClass("vol", { pct: 0, hasQuote: true, volRatio: 3.4 }), "hm-u3");
assert.equal(heatmapStepClass("vol", { pct: 0, hasQuote: true, volRatio: 1.0 }), "hm-flat");
assert.equal(heatmapStepClass("vol", { pct: 0, hasQuote: true, volRatio: null }), "hm-none");

assert.equal(heatmapStepClass("pos52", { pct: 0, hasQuote: true, pos52: 92 }), "hm-u3");
assert.equal(heatmapStepClass("pos52", { pct: 0, hasQuote: true, pos52: 8 }), "hm-d2");
assert.equal(heatmapStepClass("pos52", { pct: 0, hasQuote: true, pos52: null }), "hm-none");

// 5. Sector slugifier
assert.equal(slugifySector("Banking & Finance"), "banking-and-finance");
assert.equal(slugifySector("IT & Software"), "it-and-software");

console.log("treemap unit tests passed: all assertions ok");
