#!/usr/bin/env node
/**
 * Agent 4 — Distribution Agent
 *  - Pings IndexNow (Bing, Yandex, DuckDuckGo, Seznam, Naver) with fresh recap + core URLs.
 *  - Auto-posts to an owned Telegram channel if TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID are set.
 *  - Writes the human-approved LinkedIn/X/Reddit drafts to $GITHUB_STEP_SUMMARY (when in CI).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const INSIGHTS_PATH = path.join(ROOT, "frontend/public/data/daily-insights.json");
const SOCIAL_PATH = path.join(ROOT, "docs/social-drafts.md");

const SITE = (process.env.SITE_URL || "https://caveat-emptor-nse.vercel.app").replace(/\/$/, "");
const HOST = new URL(SITE).host;
const INDEXNOW_KEY = process.env.INDEXNOW_KEY || "c4v3at3mpt0rn5e2026indexnow8842";

const data = JSON.parse(fs.readFileSync(INSIGHTS_PATH, "utf8"));
const b = data.breadth;
const n50 = data.indices.find((i) => i.key === "NIFTY50");
const topSec = data.topSectors?.[0];
const botSec = data.bottomSectors?.[0];
const fmtPct = (n) => `${Number(n) >= 0 ? "+" : ""}${Number(n).toFixed(2)}%`;
const fmtNum = (n) => Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// 1. IndexNow ping (official freshness protocol)
const urlList = [
  `${SITE}/`,
  `${SITE}/markets`,
  `${SITE}/heatmap`,
  `${SITE}/screener`,
  `${SITE}/top-movers`,
  `${SITE}/guides/`,
  `${SITE}/recaps/`,
  `${SITE}/recaps/${data.asOf}/`,
  `${SITE}/feed.xml`,
];
try {
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: HOST,
      key: INDEXNOW_KEY,
      keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`,
      urlList,
    }),
  });
  console.log(`Agent 4 (IndexNow): HTTP ${res.status} for ${urlList.length} URLs`);
} catch (err) {
  console.warn(`Agent 4 (IndexNow): skipped (${err.message})`);
}

// 2. Owned Telegram channel broadcast (optional secrets)
const isTest = process.argv.includes("--test");
const tgToken = process.env.TELEGRAM_BOT_TOKEN;
const tgChat = process.env.TELEGRAM_CHAT_ID;
if (tgToken && tgChat) {
  const header = isTest
    ? `🧪 *Caveat Emptor — Telegram Test (${data.asOf})*`
    : `📊 *Caveat Emptor — NIFTY 500 Recap (${data.asOf})*`;
  const text = [
    header,
    n50 ? `Nifty 50: *${fmtNum(n50.close)}* (${fmtPct(n50.changePct)})` : "",
    `Breadth: *${b.adv}* ▲ / *${b.dec}* ▼ (A/D *${b.adRatio ?? "—"}*, ${b.advPct}% green)`,
    `Above SMA 20 / 50: *${b.pctAboveSma20 ?? "—"}%* / *${b.pctAboveSma50 ?? "—"}%*`,
    topSec ? `▲ Lead: ${topSec.name} (${fmtPct(topSec.avgChangePct)})` : "",
    botSec ? `▼ Lag: ${botSec.name} (${fmtPct(botSec.avgChangePct)})` : "",
    "",
    `Full recap & heatmap: ${SITE}/recaps/${data.asOf}/`,
    `_Source: ${data.source}. Educational only, not investment advice._`,
  ].filter(Boolean).join("\n");

  try {
    const res = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: tgChat, text, parse_mode: "Markdown", disable_web_page_preview: false }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.ok) {
      console.log(`Agent 4 (Telegram): sent successfully (message_id=${body.result?.message_id ?? "ok"})`);
    } else {
      console.warn(`Agent 4 (Telegram): HTTP ${res.status} — ${body.description || "unknown error"}`);
      if (isTest) process.exitCode = 1;
    }
  } catch (err) {
    console.warn(`Agent 4 (Telegram): failed (${err.message})`);
    if (isTest) process.exitCode = 1;
  }
} else {
  const msg = "Agent 4 (Telegram): skipped (set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID secrets to enable auto-broadcast)";
  console.log(msg);
  if (isTest) {
    console.error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in environment.");
    process.exitCode = 1;
  }
}

// 3. Human-approved social draft summary in GitHub Actions
if (process.env.GITHUB_STEP_SUMMARY && fs.existsSync(SOCIAL_PATH)) {
  const md = fs.readFileSync(SOCIAL_PATH, "utf8");
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${md}\n`, "utf8");
  console.log("Agent 4 (Social Queue): attached drafts to GITHUB_STEP_SUMMARY");
}
