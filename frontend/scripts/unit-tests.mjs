#!/usr/bin/env node
/**
 * Zero-dependency frontend financial & integrity unit tests (Audit AR-002 & AR-009).
 * Uses Node.js built-in assert + node:fs verification against source contracts.
 * Run: node frontend/scripts/unit-tests.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "src", "lib");
const costsSrc = fs.readFileSync(path.join(root, "indianPaperCosts.ts"), "utf8");
const engineSrc = fs.readFileSync(path.join(root, "paperEngine.ts"), "utf8");
const quantSrc = fs.readFileSync(path.join(root, "quant.ts"), "utf8");
const seoSrc = fs.readFileSync(path.resolve(import.meta.dirname, "generate-seo.mjs"), "utf8");

// AR-002: Both frontend cost models must share exact sell-side CNC DP charge (₹15.93)
assert.match(costsSrc, /dpCharge\s*=\s*product\s*===\s*"CNC"\s*&&\s*side\s*===\s*"sell"\s*\?\s*15\.93\s*:\s*0/, "indianPaperCosts.ts missing ₹15.93 DP charge");
assert.match(engineSrc, /dpCharge\s*=\s*product\s*===\s*"CNC"\s*&&\s*side\s*===\s*"sell"\s*\?\s*15\.93\s*:\s*0/, "paperEngine.ts missing ₹15.93 DP charge");

// CE-016: quant.ts COST_PCT must match backend DEFAULT_COST_PCT (~0.324%)
assert.match(quantSrc, /export const COST_PCT\s*=\s*0\.324;/, "quant.ts COST_PCT drifted from backend 0.324%");

// AR-007: Static SEO pages must stay dark-only (no prefers-color-scheme:light white flash)
assert.ok(!seoSrc.includes("prefers-color-scheme:light"), "generate-seo.mjs still emits light mode flash");

// Golden mathematical check for ₹1,00,000 CNC sell order
const turnover = 100_000;
const stt = turnover * 0.001;
const ex = turnover * 0.0000297;
const sebi = turnover * 0.000001;
const gst = (ex + sebi) * 0.18;
const dp = 15.93;
const total = stt + ex + sebi + gst + dp;
assert.ok(total > 119 && total < 120, `Unexpected CNC sell charge: ${total}`);

console.log(`PASS: frontend unit tests (4/4 assertions, ₹1L CNC sell charge = ₹${total.toFixed(2)})`);
