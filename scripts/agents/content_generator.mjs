#!/usr/bin/env node
/**
 * Agent 2 — Content & Visual Card Agent
 * Reads frontend/public/data/daily-insights.json and generates:
 *  - docs/daily-recap.md
 *  - docs/social-drafts.md (LinkedIn, X/Twitter, Reddit human-review drafts)
 *  - frontend/public/recaps/breadth-card.svg (1200x675 shareable social card)
 *  - frontend/public/data/recaps/<date>.json + index.json (archive for static SEO pages & RSS)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const IN_PATH = path.join(ROOT, "frontend/public/data/daily-insights.json");
const RECAP_MD = path.join(ROOT, "docs/daily-recap.md");
const SOCIAL_MD = path.join(ROOT, "docs/social-drafts.md");
const CARD_SVG = path.join(ROOT, "frontend/public/recaps/breadth-card.svg");
const ARCHIVE_DIR = path.join(ROOT, "frontend/public/data/recaps");
const ARCHIVE_INDEX = path.join(ARCHIVE_DIR, "index.json");
const SITE = (process.env.SITE_URL || "https://caveat-emptor-nse.vercel.app").replace(/\/$/, "");

const data = JSON.parse(fs.readFileSync(IN_PATH, "utf8"));
const fmtPct = (n) => `${Number(n) >= 0 ? "+" : ""}${Number(n).toFixed(2)}%`;
const fmtNum = (n) => Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const asOf = `${data.asOf} · ${data.asOfTimeIst}`;
const b = data.breadth;
const n50 = data.indices.find((i) => i.key === "NIFTY50");
const bnf = data.indices.find((i) => i.key === "BANKNIFTY");
const vix = data.indices.find((i) => i.key === "INDIAVIX");
const topSec = data.topSectors?.[0];
const botSec = data.bottomSectors?.[0];

// 1. Archive snapshot for Agent 3 (static SEO pages + RSS)
fs.mkdirSync(ARCHIVE_DIR, { recursive: true });
const archiveFile = path.join(ARCHIVE_DIR, `${data.asOf}.json`);
fs.writeFileSync(archiveFile, JSON.stringify(data, null, 2) + "\n", "utf8");
const allDates = fs.readdirSync(ARCHIVE_DIR)
  .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
  .map((f) => f.replace(/\.json$/, ""))
  .sort()
  .reverse();
fs.writeFileSync(ARCHIVE_INDEX, JSON.stringify({ updatedAt: data.generatedAt, dates: allDates }, null, 2) + "\n", "utf8");

// 2. docs/daily-recap.md
const indexLines = data.indices
  .map((i) => `- **${i.label}**: ${fmtNum(i.close)} (${fmtPct(i.changePct)})`)
  .join("\n");
const gainerLines = data.gainers
  .map((g) => `- [${g.symbol}](${SITE}/stocks/${g.slug}/): ₹${fmtNum(g.close)} (${fmtPct(g.changePct)})`)
  .join("\n");
const loserLines = data.losers
  .map((l) => `- [${l.symbol}](${SITE}/stocks/${l.slug}/): ₹${fmtNum(l.close)} (${fmtPct(l.changePct)})`)
  .join("\n");
const sectorLines = [
  ...(data.topSectors || []).map((s) => `- **Lead:** [${s.name}](${SITE}/sectors/${s.slug}/) (${fmtPct(s.avgChangePct)}, ${s.advPct}% advancing)`),
  ...(data.bottomSectors || []).map((s) => `- **Lag:** [${s.name}](${SITE}/sectors/${s.slug}/) (${fmtPct(s.avgChangePct)}, ${s.advPct}% advancing)`),
].join("\n");
const anomalyLines = data.anomalies.length > 0
  ? data.anomalies.map((a) => `- ${a}`).join("\n")
  : "- No extreme breadth or volatility anomalies flagged for this session.";

const recapMd = `# NIFTY 500 End-of-Day Recap — ${asOf}

Source: ${data.source} · *Descriptive data only, not investment advice.*

## Key Indices
${indexLines}

## Market Breadth (${b.total} stocks)
- **Advancing:** ${b.adv} (${b.advPct}%) · **Declining:** ${b.dec} · **Unchanged:** ${b.unch}
- **A/D Ratio:** ${b.adRatio ?? "—"}
- **Above SMA 20 / SMA 50:** ${b.pctAboveSma20 ?? "—"}% / ${b.pctAboveSma50 ?? "—"}%
- **Near 52W High / Low (within 3%):** ${b.nearHigh52Count} / ${b.nearLow52Count}

## Sector Rotation
${sectorLines}

## Notable Signals
${anomalyLines}

## Top 5 Session Gainers
${gainerLines}

## Top 5 Session Decliners
${loserLines}

---
Live recap page: ${SITE}/recaps/${data.asOf}/ · Heatmap: ${SITE}/heatmap · Top Movers: ${SITE}/top-movers
`;
fs.mkdirSync(path.dirname(RECAP_MD), { recursive: true });
fs.writeFileSync(RECAP_MD, recapMd, "utf8");

// 3. docs/social-drafts.md (human-in-the-loop review queue)
const headlineHook = data.anomalies[0] || `A/D ratio stood at ${b.adRatio ?? "—"} with ${b.adv} advancing vs ${b.dec} declining`;
const socialMd = `# Social Distribution Drafts — ${asOf}

> Review before posting. Factual data only — no buy/sell calls, no spam.  
> Shareable visual card: \`frontend/public/recaps/breadth-card.svg\` (${SITE}/recaps/breadth-card.svg)

## LinkedIn Draft
NIFTY 500 Breadth Snapshot (${data.asOf}, ${data.asOfTimeIst}):

${headlineHook}.

• Advancing: ${b.adv} (${b.advPct}%) | Declining: ${b.dec} | A/D Ratio: ${b.adRatio ?? "—"}
• Above SMA 20 / 50: ${b.pctAboveSma20 ?? "—"}% / ${b.pctAboveSma50 ?? "—"}%
• Strongest sector: ${topSec ? `${topSec.name} (${fmtPct(topSec.avgChangePct)})` : "—"}
• Weakest sector: ${botSec ? `${botSec.name} (${fmtPct(botSec.avgChangePct)})` : "—"}
${n50 ? `• Nifty 50: ${fmtNum(n50.close)} (${fmtPct(n50.changePct)})` : ""}

Full breakdown with source & timestamp on every quote (free, no login):
${SITE}/recaps/${data.asOf}/

#NIFTY500 #IndianStockMarket #MarketBreadth #NSE #CaveatEmptor

## X / Twitter Draft
NIFTY 500 close (${data.asOf}):
${n50 ? `Nifty 50 ${fmtPct(n50.changePct)}` : ""}${bnf ? ` · Bank Nifty ${fmtPct(bnf.changePct)}` : ""}${vix ? ` · VIX ${fmtNum(vix.close)}` : ""}
Breadth: ${b.adv} ▲ / ${b.dec} ▼ (A/D ${b.adRatio ?? "—"})
Above 20/50 DMA: ${b.pctAboveSma20 ?? "—"}% / ${b.pctAboveSma50 ?? "—"}%
${topSec ? `Lead: ${topSec.name} (${fmtPct(topSec.avgChangePct)})` : ""}${botSec ? ` · Lag: ${botSec.name} (${fmtPct(botSec.avgChangePct)})` : ""}

Data & heatmap (not advice): ${SITE}/recaps/${data.asOf}/

## Reddit Draft (post ONLY on genuinely notable breadth days)
**Title:** NIFTY 500 breadth check (${data.asOf}): ${b.adv} adv vs ${b.dec} dec (A/D ${b.adRatio ?? "—"})

Quick EOD breadth snapshot from official NSE end-of-day files (data only, not investment advice):
- Advancing / Declining: **${b.adv} / ${b.dec}** (${b.advPct}% green)
- Above SMA 20 / SMA 50: **${b.pctAboveSma20 ?? "—"}% / ${b.pctAboveSma50 ?? "—"}%**
- Near 52W High / Low (within 3%): **${b.nearHigh52Count} / ${b.nearLow52Count}**
- Leading sector: **${topSec ? `${topSec.name} (${fmtPct(topSec.avgChangePct)})` : "—"}**
- Lagging sector: **${botSec ? `${botSec.name} (${fmtPct(botSec.avgChangePct)})` : "—"}**

Built a free, no-login breadth & provenance viewer here if anyone wants to inspect the sector treemap: ${SITE}/recaps/${data.asOf}/
`;
fs.writeFileSync(SOCIAL_MD, socialMd, "utf8");

// 4. 1200x675 shareable SVG breadth card
const advBarW = Math.max(20, Math.round((b.advPct / 100) * 1060));
const pctColor = (n) => Number(n) >= 0 ? "#3ddc97" : "#ff6b6b";
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#070b12"/>
      <stop offset="100%" stop-color="#0f1b2d"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#d4af6a"/>
      <stop offset="100%" stop-color="#f3d9a4"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="675" fill="url(#bg)"/>
  <rect x="44" y="40" width="1112" height="595" rx="24" fill="none" stroke="rgba(212,175,106,0.28)" stroke-width="1.5"/>

  <text x="76" y="102" fill="#f3d9a4" font-family="Inter,system-ui,sans-serif" font-size="22" font-weight="700" letter-spacing="2">CAVEAT EMPTOR</text>
  <text x="1124" y="102" text-anchor="end" fill="#94a7ba" font-family="Inter,system-ui,sans-serif" font-size="18">${esc(asOf)} · NSE EOD</text>

  <text x="76" y="168" fill="#eef4fa" font-family="Inter,system-ui,sans-serif" font-size="44" font-weight="700">NIFTY 500 Market Breadth</text>
  <text x="76" y="210" fill="#94a7ba" font-family="Inter,system-ui,sans-serif" font-size="20">Source-stamped end-of-day snapshot · Educational only, not investment advice</text>

  <!-- Breadth bar -->
  <rect x="70" y="252" width="1060" height="30" rx="15" fill="#2a1c22"/>
  <rect x="70" y="252" width="${advBarW}" height="30" rx="15" fill="#3ddc97"/>
  <text x="76" y="314" fill="#3ddc97" font-family="Inter,system-ui,sans-serif" font-size="22" font-weight="700">${b.adv} Advancing (${b.advPct}%)</text>
  <text x="600" y="314" text-anchor="middle" fill="#f3d9a4" font-family="Inter,system-ui,sans-serif" font-size="22" font-weight="700">A/D Ratio: ${b.adRatio ?? "—"}</text>
  <text x="1124" y="314" text-anchor="end" fill="#ff6b6b" font-family="Inter,system-ui,sans-serif" font-size="22" font-weight="700">${b.dec} Declining</text>

  <!-- Stat tiles -->
  <rect x="70" y="352" width="336" height="122" rx="16" fill="#0d1724" stroke="rgba(255,255,255,0.09)"/>
  <text x="94" y="392" fill="#94a7ba" font-family="Inter,system-ui,sans-serif" font-size="16">NIFTY 50</text>
  <text x="94" y="438" fill="#eef4fa" font-family="Inter,system-ui,sans-serif" font-size="30" font-weight="700">${n50 ? esc(fmtNum(n50.close)) : "—"}</text>
  <text x="382" y="438" text-anchor="end" fill="${n50 ? pctColor(n50.changePct) : "#94a7ba"}" font-family="Inter,system-ui,sans-serif" font-size="22" font-weight="700">${n50 ? esc(fmtPct(n50.changePct)) : ""}</text>

  <rect x="432" y="352" width="336" height="122" rx="16" fill="#0d1724" stroke="rgba(255,255,255,0.09)"/>
  <text x="456" y="392" fill="#94a7ba" font-family="Inter,system-ui,sans-serif" font-size="16">ABOVE SMA 20 / SMA 50</text>
  <text x="456" y="438" fill="#eef4fa" font-family="Inter,system-ui,sans-serif" font-size="30" font-weight="700">${b.pctAboveSma20 ?? "—"}% / ${b.pctAboveSma50 ?? "—"}%</text>

  <rect x="794" y="352" width="336" height="122" rx="16" fill="#0d1724" stroke="rgba(255,255,255,0.09)"/>
  <text x="818" y="392" fill="#94a7ba" font-family="Inter,system-ui,sans-serif" font-size="16">NEAR 52W HIGH / LOW</text>
  <text x="818" y="438" fill="#eef4fa" font-family="Inter,system-ui,sans-serif" font-size="30" font-weight="700">${b.nearHigh52Count} / ${b.nearLow52Count}</text>

  <!-- Sector rotation line -->
  <text x="76" y="532" fill="#3ddc97" font-family="Inter,system-ui,sans-serif" font-size="21" font-weight="600">▲ Lead: ${esc(topSec ? `${topSec.name} (${fmtPct(topSec.avgChangePct)})` : "—")}</text>
  <text x="76" y="568" fill="#ff6b6b" font-family="Inter,system-ui,sans-serif" font-size="21" font-weight="600">▼ Lag: ${esc(botSec ? `${botSec.name} (${fmtPct(botSec.avgChangePct)})` : "—")}</text>

  <line x1="70" y1="594" x2="1130" y2="594" stroke="url(#gold)" stroke-opacity="0.35"/>
  <text x="76" y="620" fill="#94a7ba" font-family="Inter,system-ui,sans-serif" font-size="17">caveat-emptor-nse.vercel.app/recaps/${esc(data.asOf)}/</text>
  <text x="1124" y="620" text-anchor="end" fill="#f3d9a4" font-family="Inter,system-ui,sans-serif" font-size="17">Free · No Login · Source-Stamped</text>
</svg>
`;
fs.mkdirSync(path.dirname(CARD_SVG), { recursive: true });
fs.writeFileSync(CARD_SVG, svg, "utf8");

console.log(`Agent 2 (Content & Card): wrote daily-recap.md, social-drafts.md, breadth-card.svg, archive ${data.asOf}.json (${allDates.length} total recaps)`);
