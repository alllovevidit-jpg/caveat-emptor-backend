import assert from "node:assert/strict";
import { computePortfolioExposure } from "../src/lib/portfolioExposure.ts";

const empty = computePortfolioExposure([], 0);
assert.equal(empty.sectors.length, 0);
assert.equal(empty.topStockWeightPct, 0);

const rows = [
  { holding: { symbol: "TCS.NS", qty: 10, avgPrice: 3000 }, stock: { sector: "IT" }, value: 40000 },
  { holding: { symbol: "INFY.NS", qty: 10, avgPrice: 1500 }, stock: { sector: "IT" }, value: 20000 },
  { holding: { symbol: "HDFCBANK.NS", qty: 10, avgPrice: 1500 }, stock: { sector: "Financial Services" }, value: 20000 },
  { holding: { symbol: "SUNPHARMA.NS", qty: 10, avgPrice: 1000 }, stock: { sector: "Healthcare" }, value: 10000 },
  { holding: { symbol: "M&M.NS", qty: 5, avgPrice: 2000 }, stock: { sector: "Auto" }, value: 10000 },
];

const exp = computePortfolioExposure(rows, 100000);
assert.equal(exp.sectors.length, 4);
assert.equal(exp.sectors[0].sector, "IT");
assert.equal(exp.sectors[0].weightPct, 60);
assert.equal(exp.topStockSymbol, "TCS.NS");
assert.equal(exp.topStockWeightPct, 40);
assert.equal(exp.top3WeightPct, 80);
assert.equal(exp.diversificationLabel, "Moderate"); // HHI = 1600+400+400+100+100 = 2600

console.log("portfolio exposure unit tests passed: all assertions ok");
