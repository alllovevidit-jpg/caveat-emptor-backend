import assert from "node:assert/strict";
import { computeBollingerBands, computeKeyLevels } from "../src/lib/chartIndicators.ts";

// 1. Bollinger Bands
const flat = new Array(25).fill(100);
const bbFlat = computeBollingerBands(flat, 20, 2);
assert.equal(bbFlat.middle[18], null);
assert.equal(bbFlat.middle[19], 100);
assert.equal(bbFlat.upper[19], 100);
assert.equal(bbFlat.lower[19], 100);

const rising = Array.from({ length: 25 }, (_, i) => 100 + i);
const bbRise = computeBollingerBands(rising, 20, 2);
assert.ok(bbRise.upper[24] !== null && bbRise.middle[24] !== null && bbRise.lower[24] !== null);
assert.ok(bbRise.upper[24] > bbRise.middle[24] && bbRise.middle[24] > bbRise.lower[24]);

// 2. Key Levels
const bars = [
  { open: 100, high: 102, low: 98, close: 100 },
  { open: 100, high: 103, low: 99, close: 101 },
  { open: 101, high: 112, low: 100, close: 110 }, // swing high ~112
  { open: 110, high: 108, low: 103, close: 104 },
  { open: 104, high: 105, low: 95, close: 96 },  // swing low ~95
  { open: 96, high: 101, low: 96, close: 100 },
  { open: 100, high: 104, low: 99, close: 103 },
  { open: 103, high: 111.5, low: 102, close: 109 }, // second swing high ~111.5
  { open: 109, high: 107, low: 101, close: 102 },
  { open: 102, high: 105, low: 95.5, close: 97 }, // second swing low ~95.5
  { open: 97, high: 103, low: 97, close: 102 },
  { open: 102, high: 105, low: 100, close: 104 },
];
const levels = computeKeyLevels(bars, 2.5, 4);
assert.ok(levels.length >= 2, "Should detect support and resistance clusters");
const res = levels.find((l) => l.kind === "resistance");
const sup = levels.find((l) => l.kind === "support");
assert.ok(res && res.price > 110 && res.touches >= 2, "Resistance cluster near 111.75 with 2 touches");
assert.ok(sup && sup.price < 97 && sup.touches >= 2, "Support cluster near 95.25 with 2 touches");

console.log("chart indicator unit tests passed: all assertions ok");
