#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "frontend/src");

function walk(dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx|css)$/.test(ent.name)) out.push(p);
  }
  return out;
}

const files = walk(SRC);
const failures = [];

const FORBIDDEN_PATTERNS = [
  { name: "Sidebar leftovers", re: /TerminalSidebar|\.t-sidebar|WatchlistRail/g },
  { name: "Advice-style wording", re: /Buy setups|Sell alerts|Buy Setups|Sell Alerts|\+1 Buy|−1 Sell|-1 Sell|Sell-signal review/g },
  { name: "CB Palette label", re: /CB Palette/g },
  { name: "NIFTY 500 catch-all sector", re: /sector:\s*known\?\.sector\s*\?\?\s*"NIFTY 500"/g },
];

for (const file of files) {
  const rel = path.relative(ROOT, file);
  const text = fs.readFileSync(file, "utf8");
  for (const rule of FORBIDDEN_PATTERNS) {
    const m = text.match(rule.re);
    if (m) {
      failures.push(`${rule.name} in ${rel}: ${m.join(", ")}`);
    }
  }
}

// Check <= 3 active backdrop-filter: blur(...) declarations across CSS (excluding -webkit- duplicates)
const cssFiles = files.filter((f) => f.endsWith(".css"));
let backdropCount = 0;
for (const cf of cssFiles) {
  const text = fs.readFileSync(cf, "utf8");
  const matches = text.match(/(^|[^-])backdrop-filter\s*:\s*blur/gm);
  if (matches) backdropCount += matches.length;
}
if (backdropCount > 3) {
  failures.push(`Too many backdrop-filter declarations (${backdropCount} > 3)`);
}

console.log(`Consistency Audit: scanned ${files.length} files, backdrop-filter count=${backdropCount}`);
if (failures.length > 0) {
  console.error("FAILURES:\n" + failures.map((f) => ` - ${f}`).join("\n"));
  process.exit(1);
}
console.log("ALL CONSISTENCY CHECKS PASSED");
