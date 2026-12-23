#!/usr/bin/env node
/**
 * Weekly Breadth Report Agent
 * Aggregates archived daily recaps from frontend/public/data/recaps/
 * into a concise, shareable weekly summary (docs/weekly-report.md +
 * frontend/public/data/recaps/weekly-latest.json).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const ARCHIVE_DIR = path.join(ROOT, "frontend/public/data/recaps");
const INDEX_PATH = path.join(ARCHIVE_DIR, "index.json");
const OUT_MD = path.join(ROOT, "docs/weekly-report.md");
const OUT_JSON = path.join(ARCHIVE_DIR, "weekly-latest.json");
const SITE = (process.env.SITE_URL || "https://caveat-emptor-nse.vercel.app").replace(/\/$/, "");

if (!fs.existsSync(INDEX_PATH)) {
  console.log("Weekly Report: no recap archive yet, skipping.");
  process.exit(0);
}

const { dates = [] } = JSON.parse(fs.readFileSync(INDEX_PATH, "utf8"));
const recentDates = dates.slice(0, 5); // latest up to 5 trading sessions
const sessions = [];
for (const d of recentDates) {
  const f = path.join(ARCHIVE_DIR, `${d}.json`);
  if (!fs.existsSync(f)) continue;
  try { sessions.push(JSON.parse(fs.readFileSync(f, "utf8"))); } catch {}
}
if (!sessions.length) {
  console.log("Weekly Report: no readable session files.");
  process.exit(0);
}

const avg = (nums) => nums.length ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2)) : null;
const avgAdvPct = avg(sessions.map((s) => Number(s.breadth?.advPct ?? 0)));
const avgAd = avg(sessions.map((s) => Number(s.breadth?.adRatio)).filter((n) => Number.isFinite(n)));
const latest = sessions[0];
const oldest = sessions[sessions.length - 1];
const allAnomalies = sessions.flatMap((s) => (s.anomalies || []).map((a) => `(${s.asOf}) ${a}`));

const report = {
  periodStart: oldest.asOf,
  periodEnd: latest.asOf,
  sessionsCovered: sessions.length,
  generatedAt: new Date().toISOString(),
  avgAdvPct,
  avgAdRatio: avgAd,
  latestBreadth: latest.breadth,
  topSectorsLatest: latest.topSectors || [],
  bottomSectorsLatest: latest.bottomSectors || [],
  anomalies: allAnomalies.slice(0, 8),
};

const md = `# NIFTY 500 Weekly Breadth Report (${oldest.asOf} → ${latest.asOf})

Sessions covered: **${sessions.length}** · *Descriptive data only, not investment advice.*

## Weekly Summary
- **Average advancing share:** ${avgAdvPct ?? "—"}%
- **Average A/D ratio:** ${avgAd ?? "—"}
- **Latest close (${latest.asOf}):** ${latest.breadth.adv} advancing / ${latest.breadth.dec} declining (A/D ${latest.breadth.adRatio ?? "—"})
- **Latest % above SMA 20 / SMA 50:** ${latest.breadth.pctAboveSma20 ?? "—"}% / ${latest.breadth.pctAboveSma50 ?? "—"}%
- **Latest near 52W High / Low (3%):** ${latest.breadth.nearHigh52Count} / ${latest.breadth.nearLow52Count}

## Session-by-Session Breadth
| Date | Advancing | Declining | A/D Ratio | > SMA 20 | > SMA 50 |
| :--- | :---: | :---: | :---: | :---: | :---: |
${sessions.map((s) => `| [${s.asOf}](${SITE}/recaps/${s.asOf}/) | ${s.breadth.adv} (${s.breadth.advPct}%) | ${s.breadth.dec} | ${s.breadth.adRatio ?? "—"} | ${s.breadth.pctAboveSma20 ?? "—"}% | ${s.breadth.pctAboveSma50 ?? "—"}% |`).join("\n")}

## Notable Flags This Week
${allAnomalies.length ? allAnomalies.slice(0, 8).map((a) => `- ${a}`).join("\n") : "- No extreme breadth or volatility anomalies flagged."}

---
Explore interactive heatmap: ${SITE}/heatmap · Tools: ${SITE}/tools/ · Daily recaps: ${SITE}/recaps/
`;

fs.mkdirSync(path.dirname(OUT_MD), { recursive: true });
fs.writeFileSync(OUT_MD, md, "utf8");
fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2) + "\n", "utf8");
console.log(`Weekly Report: ${oldest.asOf} -> ${latest.asOf} (${sessions.length} sessions) -> docs/weekly-report.md`);
