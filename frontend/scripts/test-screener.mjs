import assert from "node:assert/strict";
import {
  computeRotationRows,
  computeScreenerEntries,
  computeSectorAverages,
  parseScreenerBoard,
} from "../src/lib/screenerBoards.ts";

assert.equal(parseScreenerBoard(""), "all");
assert.equal(parseScreenerBoard("momentum"), "momentum");
assert.equal(parseScreenerBoard("volume-anomaly"), "volume");
assert.equal(parseScreenerBoard("relative-strength"), "rs");
assert.equal(parseScreenerBoard("rs"), "rs");
assert.equal(parseScreenerBoard("rotation"), "rotation");

const rows = [
  {
    stock: { symbol: "TCS.NS", name: "TCS", sector: "IT" },
    quote: { price: 3500, prevClose: 3400, volume: 3000000 },
    price: 3500,
    pct: 3.0,
    signal: null,
  },
  {
    stock: { symbol: "INFY.NS", name: "Infosys", sector: "IT" },
    quote: { price: 1500, prevClose: 1500, volume: 1000000 },
    price: 1500,
    pct: 1.0,
    signal: null,
  },
  {
    stock: { symbol: "SBIN.NS", name: "SBI", sector: "Banking" },
    quote: { price: 800, prevClose: 820, volume: 5000000 },
    price: 800,
    pct: -2.0,
    signal: null,
  },
];

const analytics = {
  "TCS.NS": { rsi: 62, avgVol20: 1000000 },
  "INFY.NS": { rsi: 50, avgVol20: 1000000 },
  "SBIN.NS": { rsi: 38, avgVol20: 2500000 },
};

const avgs = computeSectorAverages(rows);
assert.equal(avgs.get("IT"), 2.0);
assert.equal(avgs.get("Banking"), -2.0);

const entries = computeScreenerEntries(rows, analytics, avgs);
const tcs = entries.find((e) => e.row.stock.symbol === "TCS.NS");
assert.equal(tcs.volRatio, 3.0);
assert.equal(tcs.momentumScore, 9.0);
assert.equal(tcs.rsScore, 1.0);

const infy = entries.find((e) => e.row.stock.symbol === "INFY.NS");
assert.equal(infy.rsScore, -1.0);

const rot = computeRotationRows(rows, analytics);
assert.equal(rot.length, 2);
assert.equal(rot[0].sectorName, "IT");
assert.equal(rot[0].status, "Advancing");
assert.equal(rot[0].avgRsi, 56);
assert.equal(rot[1].sectorName, "Banking");
assert.equal(rot[1].status, "Declining");

console.log("screener unit tests passed: all assertions ok");
