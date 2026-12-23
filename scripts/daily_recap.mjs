#!/usr/bin/env node
/**
 * Generates a factual, SEBI-safe daily NIFTY 500 market recap from static EOD JSON
 * so you can share post-market snapshots on X/Twitter, LinkedIn, or Reddit in seconds.
 * Usage: node scripts/daily_recap.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const META_PATH = path.join(ROOT, "frontend/public/data/meta.json");
const SNAP_PATH = path.join(ROOT, "frontend/public/data/snapshot.json");
const OUT_PATH = path.join(ROOT, "docs/daily-recap.md");
const SITE = process.env.SITE_URL || "https://caveat-emptor-nse.vercel.app";

const meta = JSON.parse(fs.readFileSync(META_PATH, "utf8"));
const snap = JSON.parse(fs.readFileSync(SNAP_PATH, "utf8"));
const symbols = snap.symbols || {};

const INDEX_KEYS = [
  ["NIFTY50", "Nifty 50"],
  ["BANKNIFTY", "Bank Nifty"],
  ["SENSEX", "Sensex"],
  ["INDIAVIX", "India VIX"],
];

const equities = Object.entries(symbols)
  .filter(([sym, v]) => !new Set(["NIFTY50", "BANKNIFTY", "SENSEX", "FINNIFTY", "MIDCPNIFTY", "NIFTYIT", "INDIAVIX", "NIFTY500"]).has(sym) && v && typeof v.close === "number" && v.close > 0)
  .map(([sym, v]) => ({ sym, close: v.close, pct: Number(v.changePct ?? 0) }));

const adv = equities.filter((e) => e.pct > 0.005).length;
const dec = equities.filter((e) => e.pct < -0.005).length;
const unch = equities.length - adv - dec;
const adRatio = dec > 0 ? (adv / dec).toFixed(2) : "—";
const advPct = equities.length > 0 ? ((adv / equities.length) * 100).toFixed(1) : "0.0";

const gainers = [...equities].sort((a, b) => b.pct - a.pct).slice(0, 5);
const losers = [...equities].sort((a, b) => a.pct - b.pct).slice(0, 5);

const fmtPct = (n) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
const fmtNum = (n) => Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const indexLines = INDEX_KEYS
  .filter(([k]) => symbols[k]?.close)
  .map(([k, label]) => `- **${label}**: ${fmtNum(symbols[k].close)} (${fmtPct(Number(symbols[k].changePct ?? 0))})`)
  .join("\n");

const gainerLines = gainers.map((g) => `- [${g.sym}](${SITE}/stocks/${g.sym.toLowerCase()}/): ₹${fmtNum(g.close)} (${fmtPct(g.pct)})`).join("\n");
const loserLines = losers.map((l) => `- [${l.sym}](${SITE}/stocks/${l.sym.toLowerCase()}/): ₹${fmtNum(l.close)} (${fmtPct(l.pct)})`).join("\n");

const asOf = `${meta.asOf || "Latest"} · ${meta.asOfTimeIst || "15:30 IST"}`;

const md = `# NIFTY 500 End-of-Day Recap — ${asOf}

Source: ${meta.source || "NSE end-of-day files"} · *Data only, not investment advice.*

## Key Indices
${indexLines}

## Market Breadth (${equities.length} stocks)
- **Advancing:** ${adv} (${advPct}%)
- **Declining:** ${dec}
- **Unchanged:** ${unch}
- **A/D Ratio:** ${adRatio}

## Top 5 Session Gainers
${gainerLines}

## Top 5 Session Decliners
${loserLines}

---
Explore the full interactive heatmap & movers: ${SITE}/heatmap · ${SITE}/top-movers
`;

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, md, "utf8");
console.log(md);
console.log(`Saved -> ${OUT_PATH}`);
