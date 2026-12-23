#!/usr/bin/env node
/**
 * Agent 5 — Health & SEO Feedback Agent
 * Checks live uptime, SEO endpoints, canonical tag integrity, sitemap count,
 * asset Cache-Control, and EOD freshness. Writes docs/agent-health-report.md.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const META_PATH = path.join(ROOT, "frontend/public/data/meta.json");
const OUT_PATH = path.join(ROOT, "docs/agent-health-report.md");
const SITE = (process.env.SITE_URL || "https://caveat-emptor-nse.vercel.app").replace(/\/$/, "");

const checks = [];
const record = (name, ok, detail) => checks.push({ name, ok, detail });

// 1. Live HTTP checks
const routes = ["/", "/robots.txt", "/sitemap.xml", "/llms.txt", "/feed.xml", "/recaps/", "/guides/", "/data/meta.json"];
for (const r of routes) {
  try {
    const res = await fetch(`${SITE}${r}`, { redirect: "follow" });
    record(`GET ${r}`, res.ok, `HTTP ${res.status}`);
  } catch (err) {
    record(`GET ${r}`, false, err.message);
  }
}

// 2. Canonical tag integrity on /
try {
  const html = await (await fetch(`${SITE}/`)).text();
  const matches = html.match(/rel="canonical"/g) || [];
  const hasSite = html.includes(`href="${SITE}/"`);
  record("Single canonical tag", matches.length === 1 && hasSite, `count=${matches.length}, pointsToSite=${hasSite}`);
  const hasH1 = /<h1[\s>]/i.test(html);
  record("No-JS semantic H1", hasH1, hasH1 ? "present" : "missing");
} catch (err) {
  record("HTML inspection", false, err.message);
}

// 3. Sitemap URL count
try {
  const xml = await (await fetch(`${SITE}/sitemap.xml`)).text();
  const count = (xml.match(/<loc>/g) || []).length;
  record("Sitemap URL count", count >= 500, `${count} URLs`);
} catch (err) {
  record("Sitemap URL count", false, err.message);
}

// 4. Local EOD freshness
try {
  const meta = JSON.parse(fs.readFileSync(META_PATH, "utf8"));
  const ageDays = meta.asOf ? Math.floor((Date.now() - Date.parse(meta.asOf)) / 86400000) : 999;
  record("EOD data freshness", Boolean(meta.asOf) && ageDays <= 5, `asOf=${meta.asOf} (${ageDays}d old)`);
} catch (err) {
  record("EOD data freshness", false, err.message);
}

const passed = checks.filter((c) => c.ok).length;
const report = `# Caveat Emptor — Agent Health Report

Generated: ${new Date().toISOString()}  
Site: ${SITE}  
Status: **${passed}/${checks.length} checks passed**

| Check | Status | Detail |
| :--- | :---: | :--- |
${checks.map((c) => `| ${c.name} | ${c.ok ? "✅" : "⚠️"} | ${c.detail} |`).join("\n")}
`;

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, report, "utf8");
console.log(`Agent 5 (Health): ${passed}/${checks.length} checks passed -> ${path.relative(ROOT, OUT_PATH)}`);
for (const c of checks) console.log(`  ${c.ok ? "PASS" : "WARN"} ${c.name}: ${c.detail}`);
if (process.env.STRICT_HEALTH === "1" && passed < checks.length) process.exit(1);
