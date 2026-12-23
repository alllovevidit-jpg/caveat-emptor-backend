#!/usr/bin/env node
/**
 * Agent 1 — Market Data & Insight Agent
 * Reads static EOD market data + NIFTY 500 universe CSV and extracts factual,
 * SEBI-safe daily breadth, sector rotation, unusual volume, and anomaly signals.
 * Outputs: frontend/public/data/daily-insights.json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const META_PATH = path.join(ROOT, "frontend/public/data/meta.json");
const SNAP_PATH = path.join(ROOT, "frontend/public/data/snapshot.json");
const CSV_PATH = path.join(ROOT, "backend/app/nifty500_universe.csv");
const OUT_PATH = path.join(ROOT, "frontend/public/data/daily-insights.json");

const INDEX_LIST = [
  ["NIFTY50", "Nifty 50"],
  ["BANKNIFTY", "Bank Nifty"],
  ["SENSEX", "Sensex"],
  ["FINNIFTY", "Fin Nifty"],
  ["MIDCPNIFTY", "Midcap Select"],
  ["NIFTYIT", "Nifty IT"],
  ["INDIAVIX", "India VIX"],
  ["NIFTY500", "Nifty 500"],
];
const INDEX_SET = new Set(INDEX_LIST.map(([k]) => k));

function parseCsv(text) {
  const rows = [];
  let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); cur = "";
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

const slug = (s) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const round2 = (n) => Number.isFinite(n) ? Number(n.toFixed(2)) : null;

const meta = JSON.parse(fs.readFileSync(META_PATH, "utf8"));
const snap = JSON.parse(fs.readFileSync(SNAP_PATH, "utf8"));
const symbols = snap.symbols || {};

// Map symbol -> { name, industry, sectorSlug }
const universe = new Map();
if (fs.existsSync(CSV_PATH)) {
  const [header, ...rows] = parseCsv(fs.readFileSync(CSV_PATH, "utf8"));
  const col = (n) => header.findIndex((h) => h.trim().toLowerCase() === n);
  const iName = col("company name"), iInd = col("industry"), iSym = col("symbol");
  for (const r of rows) {
    const sym = (r[iSym] || "").trim();
    if (!sym) continue;
    const ind = (r[iInd] || "Other").trim();
    universe.set(sym, { name: (r[iName] || sym).trim(), industry: ind, sectorSlug: slug(ind) });
  }
}

const indices = INDEX_LIST
  .filter(([k]) => symbols[k] && typeof symbols[k].close === "number" && symbols[k].close > 0)
  .map(([key, label]) => ({
    key,
    label,
    close: round2(symbols[key].close),
    changePct: round2(Number(symbols[key].changePct ?? 0)),
  }));

const equities = Object.entries(symbols)
  .filter(([sym, v]) => !INDEX_SET.has(sym) && v && typeof v.close === "number" && v.close > 0)
  .map(([sym, v]) => {
    const u = universe.get(sym) || { name: sym, industry: "Other", sectorSlug: "other" };
    const volRatio = v.avgVol20 > 0 && v.volume > 0 ? v.volume / v.avgVol20 : null;
    const nearHigh52 = v.h52 > 0 ? ((v.h52 - v.close) / v.h52) <= 0.03 : false;
    const nearLow52 = v.l52 > 0 ? ((v.close - v.l52) / v.l52) <= 0.03 : false;
    return {
      symbol: sym,
      slug: slug(sym),
      name: u.name,
      industry: u.industry,
      sectorSlug: u.sectorSlug,
      close: round2(v.close),
      changePct: round2(Number(v.changePct ?? 0)),
      volRatio: volRatio ? round2(volRatio) : null,
      aboveSma20: typeof v.sma20 === "number" && v.sma20 > 0 ? v.close > v.sma20 : null,
      aboveSma50: typeof v.sma50 === "number" && v.sma50 > 0 ? v.close > v.sma50 : null,
      nearHigh52,
      nearLow52,
    };
  });

const total = equities.length;
const adv = equities.filter((e) => e.changePct > 0.005).length;
const dec = equities.filter((e) => e.changePct < -0.005).length;
const unch = total - adv - dec;
const adRatio = dec > 0 ? round2(adv / dec) : null;
const advPct = total > 0 ? round2((adv / total) * 100) : 0;

const sma20Pool = equities.filter((e) => e.aboveSma20 !== null);
const sma50Pool = equities.filter((e) => e.aboveSma50 !== null);
const pctAboveSma20 = sma20Pool.length ? round2((sma20Pool.filter((e) => e.aboveSma20).length / sma20Pool.length) * 100) : null;
const pctAboveSma50 = sma50Pool.length ? round2((sma50Pool.filter((e) => e.aboveSma50).length / sma50Pool.length) * 100) : null;

const nearHigh52Count = equities.filter((e) => e.nearHigh52).length;
const nearLow52Count = equities.filter((e) => e.nearLow52).length;

const sectorMap = new Map();
for (const e of equities) {
  if (!e.industry || e.industry === "Other") continue;
  const s = sectorMap.get(e.industry) || { name: e.industry, slug: e.sectorSlug, count: 0, adv: 0, sumPct: 0 };
  s.count++;
  if (e.changePct > 0.005) s.adv++;
  s.sumPct += e.changePct;
  sectorMap.set(e.industry, s);
}
const sectors = [...sectorMap.values()]
  .filter((s) => s.count >= 3)
  .map((s) => ({
    name: s.name,
    slug: s.slug,
    count: s.count,
    avgChangePct: round2(s.sumPct / s.count),
    advPct: round2((s.adv / s.count) * 100),
  }))
  .sort((a, b) => b.avgChangePct - a.avgChangePct);

const gainers = [...equities].sort((a, b) => b.changePct - a.changePct).slice(0, 5);
const losers = [...equities].sort((a, b) => a.changePct - b.changePct).slice(0, 5);
const volumeSpikes = equities
  .filter((e) => e.volRatio !== null && e.volRatio >= 2.5)
  .sort((a, b) => b.volRatio - a.volRatio)
  .slice(0, 5);

const anomalies = [];
if (adRatio !== null && adRatio >= 2.5) anomalies.push(`Broad upward thrust: A/D ratio ${adRatio} (${advPct}% advancing)`);
else if (adRatio !== null && adRatio <= 0.4) anomalies.push(`Broad selling pressure: A/D ratio ${adRatio} (${advPct}% advancing)`);

if (sectors.length >= 2) {
  const spread = round2(sectors[0].avgChangePct - sectors[sectors.length - 1].avgChangePct);
  if (spread >= 2.0) {
    anomalies.push(`Sector rotation spread of ${spread}% between ${sectors[0].name} and ${sectors[sectors.length - 1].name}`);
  }
}

const vix = indices.find((i) => i.key === "INDIAVIX");
if (vix && Math.abs(vix.changePct) >= 5) {
  anomalies.push(`India VIX moved ${vix.changePct >= 0 ? "+" : ""}${vix.changePct}% to ${vix.close}`);
}
if (volumeSpikes.length > 0) {
  anomalies.push(`${volumeSpikes.length}+ NIFTY 500 stocks traded above 2.5× 20-day average volume`);
}

const insights = {
  asOf: meta.asOf || new Date().toISOString().slice(0, 10),
  asOfTimeIst: meta.asOfTimeIst || "15:30 IST",
  source: meta.source || "NSE end-of-day files",
  generatedAt: new Date().toISOString(),
  indices,
  breadth: {
    total,
    adv,
    dec,
    unch,
    adRatio,
    advPct,
    pctAboveSma20,
    pctAboveSma50,
    nearHigh52Count,
    nearLow52Count,
  },
  topSectors: sectors.slice(0, 3),
  bottomSectors: sectors.slice(-3).reverse(),
  gainers,
  losers,
  volumeSpikes,
  anomalies,
};

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, JSON.stringify(insights, null, 2) + "\n", "utf8");
console.log(`Agent 1 (Market Insights): ${insights.asOf} | ${total} stocks | A/D=${adRatio} | ${anomalies.length} anomalies -> ${path.relative(ROOT, OUT_PATH)}`);
