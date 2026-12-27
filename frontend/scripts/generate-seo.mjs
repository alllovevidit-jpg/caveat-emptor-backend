// Runs after `vite build`. Generates static, crawlable HTML for every NIFTY 500
// stock and sector, plus sitemap.xml and robots.txt, into dist/.
// Usage: SITE_URL=https://yourdomain.com node scripts/generate-seo.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const CSV = path.resolve(ROOT, "../backend/app/nifty500_universe.csv");
const META_JSON = path.join(ROOT, "public/data/meta.json");
const SNAPSHOT_JSON = path.join(ROOT, "public/data/snapshot.json");
const VERCEL_HOST = process.env.VERCEL_PROJECT_PRODUCTION_URL || "";
const SITE = (
  process.env.SITE_URL ||
  process.env.VITE_SITE_URL ||
  (VERCEL_HOST ? `https://${VERCEL_HOST}` : "https://caveat-emptor-nse.vercel.app")
).replace(/\/$/, "");
const BRAND = "Caveat Emptor";

let EOD_META = { asOf: "", asOfTimeIst: "15:30 IST", symbolCount: 0 };
let SNAPSHOT = { symbols: {} };
try {
  if (fs.existsSync(META_JSON)) EOD_META = { ...EOD_META, ...JSON.parse(fs.readFileSync(META_JSON, "utf8")) };
  if (fs.existsSync(SNAPSHOT_JSON)) SNAPSHOT = JSON.parse(fs.readFileSync(SNAPSHOT_JSON, "utf8"));
} catch {}
const TODAY = EOD_META.asOf || new Date().toISOString().slice(0, 10);
const SNAP_VALUES = Object.values(SNAPSHOT.symbols || {});
const PRICED_COUNT = SNAP_VALUES.length || EOD_META.symbolCount || 0;
const ADV_COUNT = SNAP_VALUES.filter((s) => Number(s?.changePct) > 0.005).length;
const DEC_COUNT = SNAP_VALUES.filter((s) => Number(s?.changePct) < -0.005).length;
const AS_OF_LABEL = EOD_META.asOf ? `${EOD_META.asOf}, ${EOD_META.asOfTimeIst || "15:30 IST"}` : TODAY;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slug = (s) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function parseCsv(text) {
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some(Boolean)) rows.push(row); row = []; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

const [header, ...data] = parseCsv(fs.readFileSync(CSV, "utf8"));
const col = (n) => header.findIndex((h) => h.trim().toLowerCase() === n);
const iName = col("company name"), iInd = col("industry"), iSym = col("symbol"), iIsin = col("isin code");
const stocks = data.filter((r) => r[iSym]).map((r) => ({
  name: r[iName].trim(), industry: r[iInd].trim(), symbol: r[iSym].trim(), isin: (r[iIsin] || "").trim(),
})).map((s) => ({ ...s, slug: slug(s.symbol), sector: slug(s.industry) }));

const sectors = {};
for (const s of stocks) (sectors[s.sector] ||= { name: s.industry, slug: s.sector, stocks: [] }).stocks.push(s);

const CSS = `:root{color-scheme:dark light;--bg:#070b12;--fg:#eef4fa;--mut:#94a7ba;--card:#0d1724;--line:rgba(255,255,255,.11);--acc:#2dd4ff;--up:#3ddc97;--dn:#ff5d5d}
@media(prefers-color-scheme:light){:root{--bg:#f6f8fb;--fg:#0b1220;--mut:#52627a;--card:#fff;--line:#dbe3ee;--acc:#0284c7;--up:#15803d;--dn:#b91c1c}}
*{box-sizing:border-box}body{margin:0;font:16px/1.65 Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--fg)}
.sd-hd{border-bottom:1px solid var(--line);background:var(--card);padding:12px 16px}.sd-hd-in{max-width:960px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.sd-brand{font-weight:700;color:var(--fg);text-decoration:none;font-size:17px}.sd-brand span{color:var(--acc)}.sd-nav{display:flex;gap:14px;font-size:14px;flex-wrap:wrap}.sd-nav a{color:var(--mut);text-decoration:none}.sd-nav a:hover{color:var(--acc)}
main{max-width:960px;margin:0 auto;padding:24px 16px 64px}a{color:var(--acc)}nav.bc{font-size:14px;color:var(--mut)}
h1{font-size:clamp(1.6rem,4vw,2.2rem);line-height:1.2;margin:.6em 0 .3em}h2{margin-top:1.8em;font-size:1.25rem}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin:14px 0}
.cta{display:inline-block;background:var(--acc);color:#070b12;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line);font-size:15px}
.grid{display:flex;flex-wrap:wrap;gap:8px;padding:0;list-style:none}.grid a{display:block;padding:6px 10px;border:1px solid var(--line);border-radius:8px;text-decoration:none;font-size:14px}
.note{font-size:13px;color:var(--mut)}footer{margin-top:40px;padding-top:18px;border-top:1px solid var(--line)}details{margin:8px 0}summary{cursor:pointer;font-weight:600}`;

const DISCLAIMER = `${BRAND} is not registered with SEBI as an investment adviser or research analyst. Nothing on this site is investment advice or a recommendation to buy or sell any security. Data may be delayed or incomplete; verify with official exchange sources before making decisions.`;

function layout({ title, desc, path: p, body, jsonld }) {
  const url = `${SITE}${p}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${url}">
<meta name="theme-color" content="#070b12"><link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png"><link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png"><link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png"><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<meta property="og:type" content="website"><meta property="og:locale" content="en_IN"><meta property="og:site_name" content="${BRAND}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${SITE}/og-image.png">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${SITE}/og-image.png"><style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, "\\u003c")}</script></head>
<body><header class="sd-hd"><div class="sd-hd-in"><a class="sd-brand" href="/">Caveat <span>Emptor</span></a><nav class="sd-nav" aria-label="Primary"><a href="/markets/">Markets</a><a href="/top-movers/">Top Movers</a><a href="/heatmap/">Heatmap</a><a href="/screener/">Screener</a><a href="/stocks/">Stocks</a><a href="/sectors/">Sectors</a><a href="/recaps/">Recaps</a></nav></div></header><main>${body}<footer class="note"><p>${esc(DISCLAIMER)}</p><p><a href="/">${BRAND}</a> · <a href="/stocks/">All NIFTY 500 stocks</a> · <a href="/sectors/">Sectors</a> · <a href="/guides/">Guides</a> · <a href="/about/">About</a> · <a href="/team/">Team</a> · <a href="/privacy/">Privacy</a></p></footer></main></body></html>`;
}

const crumbs = (items) => ({ "@type": "BreadcrumbList", itemListElement: items.map(([n, u], i) => ({ "@type": "ListItem", position: i + 1, name: n, item: `${SITE}${u}` })) });
const write = (rel, html) => { const f = path.join(DIST, rel, "index.html"); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };

const shareBar = (text, url) => `<div class="card" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:12px 16px"><span class="note" style="margin-right:4px">Share:</span><a class="cta" style="padding:7px 14px;font-size:13px;background:#25D366;color:#070b12" href="https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}" target="_blank" rel="noopener">WhatsApp</a><a class="cta" style="padding:7px 14px;font-size:13px;background:#1d9bf0;color:#fff" href="https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&amp;url=${encodeURIComponent(url)}" target="_blank" rel="noopener">Post on X</a><button type="button" data-share-copy="${esc(url)}" style="padding:7px 14px;font-size:13px;border-radius:8px;border:1px solid var(--line);background:transparent;color:var(--fg);cursor:pointer;font-weight:600">Copy link</button></div><script src="/tools/share.js" defer></script>`;

function stockPage(s) {
  const sec = sectors[s.sector];
  const peers = sec.stocks.filter((x) => x.symbol !== s.symbol).slice(0, 12);
  const p = `/stocks/${s.slug}/`;
  const snap = SNAPSHOT.symbols?.[s.symbol];
  const hasNum = (v) => typeof v === "number" && Number.isFinite(v);
  const snapPx = hasNum(snap?.close) && snap.close > 0 ? `₹${snap.close.toFixed(2)}` : "";
  const snapPct = hasNum(snap?.changePct) ? `${snap.changePct >= 0 ? "+" : ""}${snap.changePct.toFixed(2)}%` : "";
  const volRatio = hasNum(snap?.volume) && hasNum(snap?.avgVol20) && snap.avgVol20 > 0 ? (snap.volume / snap.avgVol20).toFixed(2) : "";
  const trendNote = hasNum(snap?.close) && hasNum(snap?.sma20) && hasNum(snap?.sma50)
    ? `${s.symbol} closed ${snap.close >= snap.sma20 ? "above" : "below"} its 20-day SMA (₹${snap.sma20.toFixed(2)}) and ${snap.close >= snap.sma50 ? "above" : "below"} its 50-day SMA (₹${snap.sma50.toFixed(2)}).`
    : "";
  const title = snapPx
    ? `${s.symbol} Share Price ${snapPx} (${snapPct}) — Technicals | ${BRAND}`
    : `${s.name} (${s.symbol}) — Technical Snapshot | ${BRAND}`;
  const desc = `${s.name} (NSE: ${s.symbol})${snapPx ? ` closed at ${snapPx} (${snapPct})` : ""}${hasNum(snap?.rsi14) ? `, RSI(14) ${snap.rsi14.toFixed(1)}` : ""}${hasNum(snap?.atr14) ? `, ATR(14) ₹${snap.atr14.toFixed(2)}` : ""}${hasNum(snap?.h52) && hasNum(snap?.l52) ? `, 52W ₹${snap.l52.toFixed(0)}–₹${snap.h52.toFixed(0)}` : ""} as of ${AS_OF_LABEL}. Free NIFTY 500 snapshot.`;
  const faqs = [
    [`What is ${s.symbol}?`, `${s.symbol} is the NSE trading symbol of ${s.name}, a constituent of the NIFTY 500 index in the ${s.industry} industry group${s.isin ? `, with ISIN ${s.isin}` : ""}.`],
    [`What is ${s.symbol}'s latest technical snapshot?`, `${snapPx ? `As of ${AS_OF_LABEL}, ${s.symbol} closed at ${snapPx} (${snapPct})` : `Latest price data pending for ${s.symbol}`}${hasNum(snap?.rsi14) ? `, with RSI(14) at ${snap.rsi14.toFixed(1)}` : ""}${hasNum(snap?.atr14) ? ` and ATR(14) at ₹${snap.atr14.toFixed(2)}` : ""}. ${trendNote}`],
    [`Which sector is ${s.name} in?`, `${s.name} is classified under ${s.industry}. ${BRAND} lists ${sec.stocks.length} NIFTY 500 stocks in this group.`],
    [`Is ${BRAND} investment advice?`, `No. ${BRAND} is an educational research tool and does not recommend buying or selling any security.`],
  ];
  const jsonld = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebPage", name: title, url: `${SITE}${p}`, description: desc, dateModified: TODAY, isPartOf: { "@type": "WebSite", name: BRAND, url: SITE } },
    crumbs([["Home", "/"], ["Stocks", "/stocks/"], [sec.name, `/sectors/${sec.slug}/`], [s.name, p]]),
    { "@type": "FAQPage", mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ] };
  const techRows = snapPx ? `
<div class="card">
<h2>Technical Snapshot (${esc(AS_OF_LABEL)})</h2>
<table>
<tr><th>Last Close</th><td>${esc(snapPx)} (${esc(snapPct)})</td></tr>
${hasNum(snap?.sma20) ? `<tr><th>SMA (20)</th><td>₹${snap.sma20.toFixed(2)} (${snap.close >= snap.sma20 ? "Price above" : "Price below"})</td></tr>` : ""}
${hasNum(snap?.sma50) ? `<tr><th>SMA (50)</th><td>₹${snap.sma50.toFixed(2)} (${snap.close >= snap.sma50 ? "Price above" : "Price below"})</td></tr>` : ""}
${hasNum(snap?.rsi14) ? `<tr><th>RSI (14)</th><td>${snap.rsi14.toFixed(2)}</td></tr>` : ""}
${hasNum(snap?.atr14) ? `<tr><th>ATR (14)</th><td>₹${snap.atr14.toFixed(2)}</td></tr>` : ""}
${hasNum(snap?.atr14) && hasNum(snap?.close) && snap.close > 0 ? (() => {
  const atrPct = (snap.atr14 / snap.close) * 100;
  const tier = atrPct < 1.8 ? "Low" : atrPct < 3.0 ? "Moderate" : atrPct < 4.5 ? "High" : "Extreme";
  const var95 = atrPct * 1.15;
  return `<tr><th>Volatility Risk Tier</th><td>${tier} (ATR ${atrPct.toFixed(2)}%/day)</td></tr><tr><th>Est. 1-Day 95% Move Risk</th><td>±${var95.toFixed(2)}%</td></tr>`;
})() : ""}
${hasNum(snap?.h52) && hasNum(snap?.l52) ? `<tr><th>52-Week Range</th><td>₹${snap.l52.toFixed(2)} – ₹${snap.h52.toFixed(2)}</td></tr>` : ""}
${volRatio ? `<tr><th>Volume vs 20D Avg</th><td>${volRatio}×</td></tr>` : ""}
</table>
<p class="note" style="margin-top:10px">Descriptive daily-close indicators from ${esc(EOD_META.source || "NSE EOD files")}. Not investment advice.</p>
</div>` : "";
  const body = `<nav class="bc"><a href="/">Home</a> › <a href="/stocks/">Stocks</a> › <a href="/sectors/${sec.slug}/">${esc(sec.name)}</a></nav>
<h1>${esc(s.name)} (${esc(s.symbol)}) — Technical Analysis &amp; Snapshot</h1>
<p>${esc(s.name)} trades on the NSE as <strong>${esc(s.symbol)}</strong> and is part of the NIFTY 500 in the <a href="/sectors/${sec.slug}/">${esc(sec.name)}</a> industry group. ${esc(trendNote)}</p>
<p><a class="cta" href="/?symbol=${encodeURIComponent(s.symbol)}">Open ${esc(s.symbol)} on live dashboard</a> <a href="/tools/position-size-calculator/" style="margin-left:12px">ATR Position Calculator →</a> <a href="/tools/stt-calculator/" style="margin-left:12px">STT Calculator →</a></p>
${shareBar(`${s.name} (${s.symbol})${snapPx ? ` ${snapPx} (${snapPct})` : ""} — NIFTY 500 technical snapshot on Caveat Emptor:`, `${SITE}${p}`)}
${techRows}
<div class="card"><table><tr><th>Company</th><td>${esc(s.name)}</td></tr><tr><th>NSE symbol</th><td>${esc(s.symbol)}</td></tr><tr><th>Industry</th><td>${esc(s.industry)}</td></tr>${s.isin ? `<tr><th>ISIN</th><td>${esc(s.isin)}</td></tr>` : ""}<tr><th>Index</th><td>NIFTY 500</td></tr></table></div>
<h2>Other ${esc(sec.name)} stocks in the NIFTY 500</h2><ul class="grid">${peers.map((x) => `<li><a href="/stocks/${x.slug}/">${esc(x.symbol)}</a></li>`).join("")}</ul>
<p><a href="/sectors/${sec.slug}/">See all ${sec.stocks.length} ${esc(sec.name)} stocks →</a></p>
<h2>Frequently asked questions</h2>${faqs.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}`;
  write(`stocks/${s.slug}`, layout({ title, desc, path: p, body, jsonld }));
}

function sectorPage(sec) {
  const p = `/sectors/${sec.slug}/`;
  const title = `${sec.name} Stocks in the NIFTY 500 (${sec.stocks.length} companies) | ${BRAND}`;
  const desc = `Browse all ${sec.stocks.length} NIFTY 500 stocks in ${sec.name}. Explore price action and technical signals for each on ${BRAND}.`;
  const jsonld = { "@context": "https://schema.org", "@graph": [
    { "@type": "CollectionPage", name: title, url: `${SITE}${p}`, description: desc },
    crumbs([["Home", "/"], ["Sectors", "/sectors/"], [sec.name, p]]),
    { "@type": "ItemList", itemListElement: sec.stocks.map((s, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/stocks/${s.slug}/`, name: s.name })) },
  ] };
  const body = `<nav class="bc"><a href="/">Home</a> › <a href="/sectors/">Sectors</a></nav><h1>${esc(sec.name)} stocks in the NIFTY 500</h1>
<p>${sec.stocks.length} NIFTY 500 companies are classified under ${esc(sec.name)}. Select one to see its profile and open it on the live dashboard.</p>
<div class="card"><table>${sec.stocks.map((s) => `<tr><td><a href="/stocks/${s.slug}/">${esc(s.name)}</a></td><td>${esc(s.symbol)}</td></tr>`).join("")}</table></div>`;
  write(`sectors/${sec.slug}`, layout({ title, desc, path: p, body, jsonld }));
}

function indexPages() {
  const secList = Object.values(sectors).sort((a, b) => b.stocks.length - a.stocks.length);
  write("sectors", layout({ title: `NIFTY 500 Sectors | ${BRAND}`, desc: `All ${secList.length} industry groups in the NIFTY 500 with their constituent stocks.`, path: "/sectors/",
    jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: "NIFTY 500 Sectors", url: `${SITE}/sectors/` },
    body: `<h1>NIFTY 500 sectors</h1><div class="card"><table>${secList.map((s) => `<tr><td><a href="/sectors/${s.slug}/">${esc(s.name)}</a></td><td>${s.stocks.length} stocks</td></tr>`).join("")}</table></div>` }));
  const sorted = [...stocks].sort((a, b) => a.name.localeCompare(b.name));
  write("stocks", layout({ title: `All NIFTY 500 Stocks A–Z | ${BRAND}`, desc: `Complete list of ${stocks.length} NIFTY 500 constituents with symbols and sectors.`, path: "/stocks/",
    jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: "NIFTY 500 stocks", url: `${SITE}/stocks/` },
    body: `<h1>All NIFTY 500 stocks (A–Z)</h1><ul class="grid">${sorted.map((s) => `<li><a href="/stocks/${s.slug}/" title="${esc(s.name)}">${esc(s.symbol)}</a></li>`).join("")}</ul>` }));
}

function trustPages() {
  write("about", layout({
    title: `About ${BRAND} — Source-Aware NIFTY 500 Research Terminal`,
    desc: `${BRAND} is an independent, free dashboard for the NIFTY 500 showing live market breadth, price action, and technical indicators with explicit data provenance.`,
    path: "/about/",
    jsonld: { "@context": "https://schema.org", "@type": "AboutPage", name: `About ${BRAND}`, url: `${SITE}/about/`, dateModified: TODAY },
    body: `<nav class="bc"><a href="/">Home</a> › About</nav>
<h1>About ${BRAND}</h1>
<p>${BRAND} is an independent, free dashboard for the NIFTY 500. It brings live prices, market breadth and technical indicators into one place, and it tells you where every number comes from.</p>
<div class="card"><h2>Data sources</h2><p>Fyers &amp; Upstox (optional live feeds) · NSE (end-of-day &amp; polling) · Yahoo Finance (delayed fallback). Quote provenance and IST timestamps are stamped directly in the interface.</p></div>
<p><a class="cta" href="/#about">Open About in live terminal</a></p>`,
  }));

  write("team", layout({
    title: `Team — ${BRAND}`,
    desc: `The people behind ${BRAND}: Vidit Pandey (Owner) and Vedant Shekhar Tripathi (Co-owner).`,
    path: "/team/",
    jsonld: { "@context": "https://schema.org", "@type": "ContactPage", name: `${BRAND} Team`, url: `${SITE}/team/`, dateModified: TODAY },
    body: `<nav class="bc"><a href="/">Home</a> › Team</nav>
<h1>The people behind ${BRAND}</h1>
<p>Questions, data issues or feedback? Write to either of us.</p>
<div class="card"><h2>Vidit Pandey — Owner</h2><p>Email: <a href="mailto:alllovevidit@gmail.com">alllovevidit@gmail.com</a> · GitHub: <a href="https://github.com/alllovevidit-jpg">github.com/alllovevidit-jpg</a></p></div>
<div class="card"><h2>Vedant Shekhar Tripathi — Co-owner</h2><p>Email: <a href="mailto:vedantshekhartripathi@gmail.com">vedantshekhartripathi@gmail.com</a> · LinkedIn: <a href="https://www.linkedin.com/in/vedant-shekhar-tripathi-b808b4358/">linkedin.com/in/vedant-shekhar-tripathi-b808b4358</a></p></div>
<p><a class="cta" href="/#team">Open Team in live terminal</a></p>`,
  }));

  write("privacy", layout({
    title: `Privacy & Terms — ${BRAND}`,
    desc: `How ${BRAND} handles browser-local storage, server API requests, third-party hosts, and educational research terms.`,
    path: "/privacy/",
    jsonld: { "@context": "https://schema.org", "@type": "WebPage", name: `${BRAND} Privacy`, url: `${SITE}/privacy/`, dateModified: TODAY },
    body: `<nav class="bc"><a href="/">Home</a> › Privacy</nav>
<h1>Privacy &amp; Terms</h1>
<div class="card"><h2>What stays on your device</h2><p>Watchlists, paper holdings, trade logs, research notes, and UI preferences are stored locally in your browser's <code>localStorage</code> (<code>marketmind.*</code>).</p></div>
<div class="card"><h2>What our servers receive</h2><p>Market API requests transmit standard HTTP headers, requested symbols, and client IP metadata needed for quote streaming and rate limiting.</p></div>
<div class="card"><h2>Third parties</h2><p>Frontend hosted on Vercel, backend hosted on Render, market quotes sourced via Fyers/Upstox (when configured), NSE, and Yahoo Finance.</p></div>
<p><a class="cta" href="/#privacy">Open Privacy in live terminal</a></p>`,
  }));
}

function appRoutePages() {
  const secList = Object.values(sectors);
  const breadthNote = PRICED_COUNT > 0 ? `${ADV_COUNT} advancers, ${DEC_COUNT} decliners across ${PRICED_COUNT} stocks as of ${AS_OF_LABEL}` : `${stocks.length} NIFTY 500 stocks`;
  const pricedNote = breadthNote;
  const boards = [
    ["momentum", "Momentum Screener", "Rank NIFTY 500 stocks by day move weighted by 20-day volume ratio."],
    ["volume", "Volume Anomaly Screener", "Spot NIFTY 500 stocks trading at unusual multiples of their 20-day average volume."],
    ["rs", "Relative Strength Screener", "Compare each stock's daily move against its sector peers."],
    ["rotation", "Sector Rotation Screener", "Compare NIFTY 500 industry groups by average return and breadth."],
  ];

  const staticRoutes = [
    ["markets", `Indian Markets Today (${AS_OF_LABEL}) | ${BRAND}`, `Indian market breadth, NIFTY indices, near-52W counts, and unusual volume movers (${pricedNote}).`, "/markets/", "Markets", "Indian Markets Today"],
    ["top-movers", `Top Movers — NIFTY 500 (${AS_OF_LABEL}) | ${BRAND}`, `Today's top gainers, losers, volume surges, and 52-week breakouts across NIFTY 500 (${pricedNote}).`, "/top-movers/", "Top Movers", "NIFTY 500 Top Movers"],
    ["heatmap", `NIFTY 500 Sector Heatmap (${AS_OF_LABEL}) | ${BRAND}`, `Interactive treemap of ${stocks.length} NIFTY 500 stocks across ${secList.length} sectors (${pricedNote}).`, "/heatmap/", "Heatmap", "NIFTY 500 Sector Heatmap"],
    ["screener", `NIFTY 500 Stock Screener (${AS_OF_LABEL}) | ${BRAND}`, `Screen ${stocks.length} NIFTY 500 stocks across Momentum, Volume Anomaly, Relative Strength, and Rotation (${pricedNote}).`, "/screener/", "Screener", "NIFTY 500 Stock Screener"],
    ["charts", `Stock Charts & Technicals (${AS_OF_LABEL}) | ${BRAND}`, `OHLC Candlestick charts, volume, SMA 20/50, and RSI(14) for NIFTY 500 stocks (${pricedNote}).`, "/charts/", "Charts", "Stock Charts & Technicals"],
    ["portfolio", `Paper Portfolio Risk Manager | ${BRAND}`, "Browser-local simulated paper portfolio with trailing stops and risk sizing.", "/portfolio/", "Portfolio", "Paper Portfolio Risk Manager"],
    ["evidence", `Signal Track Record & Evidence | ${BRAND}`, "Transparent rule-based signal backtest statistics and data provenance checks for NIFTY 500.", "/evidence/", "Signal Evidence", "Signal Track Record & Evidence"],
    ["news", `Indian Market News & Headlines | ${BRAND}`, "Latest curated Indian stock market headlines and macro context.", "/news/", "Market News", "Indian Market News"],
    ["about", `About ${BRAND} | Free Indian Market Intelligence`, `${BRAND} is a free, zero-tracker research workspace for NIFTY 500 breadth, rule-based signals, and paper risk.`, "/about/", "About", `About ${BRAND}`],
    ["team", `The Founders | ${BRAND}`, `Meet the builders behind ${BRAND}: Vidit Pandey and Vedant Shekhar Tripathi.`, "/team/", "Team", "The Founders"],
    ["privacy", `Privacy & Terms | ${BRAND}`, `${BRAND} stores watchlists and paper portfolios locally in your browser with zero trackers or logins.`, "/privacy/", "Privacy", "Privacy & Terms"],
  ];

  for (const [slugName, title, desc, p, label, h1] of staticRoutes) {
    write(slugName, layout({
      title,
      desc,
      path: p,
      jsonld: { "@context": "https://schema.org", "@type": "WebPage", name: title, url: `${SITE}${p}`, dateModified: TODAY },
      body: `<nav class="bc"><a href="/">Home</a> › ${esc(label)}</nav><h1>${esc(h1)}</h1><p>${esc(desc)}</p><p><a class="cta" href="${p}">Open ${esc(label)} in live terminal</a></p>`,
    }));
  }

  for (const [bSlug, bTitle, bDesc] of boards) {
    const p = `/screener/${bSlug}/`;
    write(`screener/${bSlug}`, layout({
      title: `${bTitle} (${AS_OF_LABEL}) | ${BRAND}`,
      desc: `${bDesc} Updated ${AS_OF_LABEL}.`,
      path: p,
      jsonld: { "@context": "https://schema.org", "@type": "WebPage", name: bTitle, url: `${SITE}${p}`, dateModified: TODAY },
      body: `<nav class="bc"><a href="/">Home</a> › <a href="/screener/">Screener</a> › ${esc(bTitle)}</nav><h1>${esc(bTitle)}</h1><p>${esc(bDesc)} (${esc(pricedNote)}).</p><p><a class="cta" href="${p}">Open ${esc(bTitle)}</a></p>`,
    }));
  }

  for (const sec of secList) {
    const p = `/heatmap/sector/${sec.slug}/`;
    write(`heatmap/sector/${sec.slug}`, layout({
      title: `${sec.name} Sector Heatmap (${sec.stocks.length} stocks, ${AS_OF_LABEL}) | ${BRAND}`,
      desc: `Explore ${sec.stocks.length} NIFTY 500 stocks in ${sec.name} on the Caveat Emptor sector heatmap (${pricedNote}).`,
      path: p,
      jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: `${sec.name} Sector Heatmap`, url: `${SITE}${p}`, dateModified: TODAY },
      body: `<nav class="bc"><a href="/">Home</a> › <a href="/heatmap/">Heatmap</a> › ${esc(sec.name)}</nav><h1>${esc(sec.name)} Sector Heatmap</h1><p>${sec.stocks.length} NIFTY 500 stocks in ${esc(sec.name)} (${esc(pricedNote)}).</p><p><a class="cta" href="${p}">Open ${esc(sec.name)} heatmap</a></p>`,
    }));
  }
}

function guidePages() {
  const guides = [
    {
      slug: "nifty-500-market-breadth",
      title: `How to Read NIFTY 500 Market Breadth & Sector Rotation | ${BRAND}`,
      h1: "How to Read NIFTY 500 Market Breadth & Sector Rotation",
      desc: "Learn how advances, declines, advance-decline ratios, and sector participation reveal what is happening beneath headline Indian index levels.",
      ctaHref: "/heatmap",
      ctaLabel: "Explore the live NIFTY 500 Heatmap",
      html: `
        <p>Headline indices like NIFTY 50 are market-cap weighted, so a sharp move in three or four heavyweight stocks can mask what the broader Indian equity market is actually doing. <strong>Market breadth</strong> measures participation across all ~500 constituents in the NIFTY 500.</p>
        <h2>Core breadth metrics to watch</h2>
        <ul>
          <li><strong>Advances vs. Declines:</strong> The raw count of stocks closing above versus below their previous session close.</li>
          <li><strong>Advance-Decline (A/D) Ratio:</strong> Advances divided by declines. A reading above 1.0 indicates broad upward participation; below 1.0 indicates selling pressure across more stocks.</li>
          <li><strong>% Above SMA 20 &amp; SMA 50:</strong> Shows whether stocks are broadly holding short- and medium-term trend averages.</li>
          <li><strong>Near 52-Week Highs / Lows:</strong> Highlights where momentum is concentrating across sectors.</li>
        </ul>
        <h2>Why sector rotation matters</h2>
        <p>Even on a flat index day, capital frequently rotates from one industry group (such as IT or Pharma) into another (such as Banks or Auto). Viewing sectors as a <a href="/heatmap">proportional treemap</a> reveals participation immediately instead of forcing you to scan 500 tickers one by one.</p>
        <h2>Caveat Emptor note</h2>
        <p>Breadth and rotation readings are descriptive market statistics, not investment advice. Always verify quote timestamps and data provenance before drawing conclusions.</p>
      `,
    },
    {
      slug: "indian-stock-backtest-costs-stt-gst",
      title: `Indian Equity Backtesting Costs Explained: STT, GST, Stamp Duty & Slippage | ${BRAND}`,
      h1: "Indian Equity Backtesting Costs Explained",
      desc: "A practical breakdown of NSE delivery transaction costs—brokerage, STT, exchange fees, SEBI charges, 18% GST, stamp duty, and slippage—and why realistic backtests deduct them.",
      ctaHref: "/evidence",
      ctaLabel: "View the Signal Track Record & Cost Model",
      html: `
        <p>A trading strategy that looks profitable in a zero-cost spreadsheet often turns negative once real Indian market execution frictions are deducted. Realistic backtesting models both <strong>timing</strong> and <strong>statutory charges</strong>.</p>
        <h2>Timing: avoiding look-ahead bias</h2>
        <p>Any signal calculated from day <em>T</em>'s closing candle must not assume it can execute at day <em>T</em>'s close. A fair walk-forward test evaluates signals on completed sessions only and simulates execution at the <strong>next eligible session's open</strong>, accounting for overnight gaps.</p>
        <h2>Key Indian equity delivery costs</h2>
        <ul>
          <li><strong>Brokerage:</strong> Flat or percentage fee charged by the broker (often zero on delivery with discount brokers, but configurable).</li>
          <li><strong>STT (Securities Transaction Tax):</strong> Government levy applied to NSE equity delivery transactions.</li>
          <li><strong>Exchange Transaction Charges &amp; SEBI Turnover Fee:</strong> Small basis-point charges levied on turnover.</li>
          <li><strong>GST (18%):</strong> Applied to brokerage, exchange charges, and SEBI fees.</li>
          <li><strong>Stamp Duty:</strong> State/central duty applied on the buy side of equity delivery trades.</li>
          <li><strong>Slippage:</strong> The practical gap between the theoretical open price and the actual fill price.</li>
        </ul>
        <h2>Why Caveat Emptor publishes honest results</h2>
        <p>On the <a href="/evidence">Evidence &amp; Backtest</a> page, we disclose plainly when technical rules fail to show a reliable edge after realistic costs. Treating indicators as descriptive context—not guaranteed forecasts—is the foundation of disciplined research.</p>
      `,
    },
    {
      slug: "atr-position-sizing-india",
      title: `ATR-Based Position Sizing Without Risking Real Money | ${BRAND}`,
      h1: "ATR-Based Position Sizing Without Risking Real Money",
      desc: "Understand how Average True Range (ATR) adjusts simulated position sizes to each stock's volatility using a fixed percentage risk budget.",
      ctaHref: "/portfolio",
      ctaLabel: "Try the Browser-Local Paper Portfolio",
      html: `
        <p>Putting the exact same rupee amount into a calm large-cap bank and a volatile mid-cap stock exposes you to completely different downside risk. <strong>ATR-based position sizing</strong> normalizes every simulated idea to a consistent risk budget.</p>
        <h2>How it works</h2>
        <ol>
          <li><strong>Choose a paper risk budget:</strong> For example, risking <code>1%</code> of a simulated portfolio on one idea.</li>
          <li><strong>Measure volatility with ATR(14):</strong> Average True Range captures typical daily price movement including overnight gaps.</li>
          <li><strong>Define a stop distance:</strong> For example, <code>2 × ATR</code> below the entry price.</li>
          <li><strong>Calculate quantity:</strong> <code>Risk Amount ÷ Stop Distance = Shares</code>. Volatile stocks automatically receive smaller quantities; steadier stocks receive larger ones.</li>
        </ol>
        <h2>Practising safely in your browser</h2>
        <p>Caveat Emptor's <a href="/portfolio">Paper Portfolio</a> runs 100% locally in your browser storage. No real money is moved, no account is required, and no data leaves your device. Educational simulation only—not investment advice.</p>
      `,
    },
    {
      slug: "nse-advance-decline-ratio",
      title: `NSE Advance-Decline Ratio Explained: Reading Market Participation | ${BRAND}`,
      h1: "NSE Advance-Decline Ratio Explained",
      desc: "Learn how to calculate and interpret the NSE advance-decline (A/D) ratio across the NIFTY 500 to spot narrow rallies versus broad participation.",
      ctaHref: "/markets",
      ctaLabel: "Check today's breadth on Markets",
      html: `
        <p>The <strong>Advance-Decline (A/D) Ratio</strong> compares how many stocks finished higher against how many finished lower in a trading session. On the NIFTY 500, it acts as a quick participation check alongside headline index moves.</p>
        <h2>Formula</h2>
        <p><code>A/D Ratio = Advancing Stocks ÷ Declining Stocks</code></p>
        <ul>
          <li><strong>Above 1.0:</strong> More constituents rose than fell—indicating broad participation.</li>
          <li><strong>Near 1.0:</strong> Roughly balanced session; sector rotation often drives individual movers.</li>
          <li><strong>Below 1.0:</strong> Decliners outnumber advancers—even if heavyweight index stocks keep NIFTY 50 flat or slightly green.</li>
        </ul>
        <p>Compare the daily A/D ratio with <a href="/heatmap">sector heatmap participation</a> and the share of stocks above their 20-day and 50-day moving averages on <a href="/markets">Markets</a>.</p>
      `,
    },
    {
      slug: "bollinger-percent-b-guide",
      title: `Bollinger %B Indicator Explained: Trend Position & Volatility | ${BRAND}`,
      h1: "Bollinger %B Indicator Explained",
      desc: "How Bollinger %B expresses where a stock's closing price sits relative to its upper and lower Bollinger Bands, with clear Indian-equity examples.",
      ctaHref: "/screener",
      ctaLabel: "Inspect indicators in the Screener",
      html: `
        <p><strong>Bollinger %B</strong> turns the classic 20-day Bollinger Bands into a single number showing where the current price stands inside (or outside) its recent volatility envelope.</p>
        <h2>Formula</h2>
        <p><code>%B = (Close − Lower Band) ÷ (Upper Band − Lower Band)</code></p>
        <ul>
          <li><strong>%B = 1.0:</strong> Price is right at the upper band.</li>
          <li><strong>%B = 0.5:</strong> Price sits at the 20-day simple moving average (middle band).</li>
          <li><strong>%B = 0.0:</strong> Price is right at the lower band.</li>
          <li><strong>Above 1.0 or below 0.0:</strong> Price has temporarily closed outside its 2-standard-deviation envelope—often during strong momentum or sharp shocks.</li>
        </ul>
        <p>Remember: Bollinger %B is a descriptive volatility measure, never a standalone buy or sell trigger. Always check the accompanying <a href="/evidence">historical backtest evidence</a>.</p>
      `,
    },
    {
      slug: "chandelier-exit-atr-stops",
      title: `Chandelier Exit Trailing Stop-Loss Explained With ATR | ${BRAND}`,
      h1: "Chandelier Exit Trailing Stop-Loss Explained",
      desc: "Understand how the Chandelier Exit uses Average True Range (ATR) from the highest high to adapt trailing stop distances to stock volatility.",
      ctaHref: "/portfolio",
      ctaLabel: "Test risk sizing in Paper Portfolio",
      html: `
        <p>Fixed percentage stop-losses treat a calm utility stock and a volatile mid-cap identically. The <strong>Chandelier Exit</strong> sets a volatility-adjusted trailing reference level using the highest high over a lookback window (commonly 22 sessions) minus a multiple of ATR.</p>
        <h2>Formula (Long Reference)</h2>
        <p><code>Chandelier Exit = Highest High(22) − (3 × ATR(22))</code></p>
        <ul>
          <li><strong>Adapts to volatility:</strong> Widens automatically during turbulent periods and tightens in calm trends.</li>
          <li><strong>Ratchets upward:</strong> Used as a trailing reference level that steps up as new highs print.</li>
          <li><strong>Gap risk caveat:</strong> In NSE cash equities, overnight news can cause a stock to open well below any theoretical stop level—realistic backtests account for gaps and execution slippage.</li>
        </ul>
        <p>Explore simulated position sizing and risk budgets locally in the <a href="/portfolio">Paper Portfolio</a>.</p>
      `,
    },
  ];

  const faqs = [
    ["Is Caveat Emptor free to use?", "Yes. Caveat Emptor is free with no login required, $0/month infrastructure, and a browser-local paper portfolio."],
    ["Is Caveat Emptor SEBI-registered investment advice?", "No. Caveat Emptor is not registered with SEBI as an investment adviser or research analyst. Everything on the site is educational and informational only."],
    ["Where do the stock prices come from?", "Prices come from NSE's official end-of-day files and, when available, delayed intraday quotes. Every quote displays its source and IST timestamp."],
    ["How does Caveat Emptor handle backtest costs?", "Backtests evaluate completed daily close bars, enter at the next eligible session open, and deduct configurable Indian delivery charges including brokerage, STT, exchange fees, GST, stamp duty, and slippage."],
  ];

  // Index page: /guides/ with FAQPage JSON-LD for rich snippets
  write("guides", layout({
    title: `Research Guides — Indian Stock Market Breadth, Backtesting & Risk | ${BRAND}`,
    desc: "Plain-language educational guides on NIFTY 500 market breadth, NSE A/D ratio, Bollinger %B, Chandelier Exit, backtest costs (STT, GST, stamp duty), and ATR position sizing.",
    path: "/guides/",
    jsonld: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CollectionPage",
          name: `Research Guides | ${BRAND}`,
          url: `${SITE}/guides/`,
          dateModified: TODAY,
        },
        {
          "@type": "FAQPage",
          mainEntity: faqs.map(([q, a]) => ({
            "@type": "Question",
            name: q,
            acceptedAnswer: { "@type": "Answer", text: a },
          })),
        },
      ],
    },
    body: `<nav class="bc"><a href="/">Home</a> › Guides</nav><h1>Research Guides</h1><p>Plain-language, educational notes on how Caveat Emptor measures NIFTY 500 breadth, technical indicators, backtest costs, and simulated risk. Research only, not investment advice.</p><ul>${guides.map((g) => `<li style="margin:12px 0"><a href="/guides/${g.slug}/" style="font-weight:600;font-size:17px">${esc(g.h1)}</a><br><span class="mut">${esc(g.desc)}</span></li>`).join("")}</ul><h2>Frequently Asked Questions</h2>${faqs.map(([q, a]) => `<h3>${esc(q)}</h3><p class="mut">${esc(a)}</p>`).join("")}<p style="margin-top:24px"><a class="cta" href="/desk">Open the live desk</a></p>`,
  }));

  for (const g of guides) {
    const p = `/guides/${g.slug}/`;
    write(`guides/${g.slug}`, layout({
      title: g.title,
      desc: g.desc,
      path: p,
      jsonld: {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Article",
            headline: g.h1,
            description: g.desc,
            dateModified: TODAY,
            author: [{ "@type": "Person", name: "Vidit Pandey" }, { "@type": "Person", name: "Vedant Shekhar Tripathi" }],
            publisher: { "@type": "Organization", name: BRAND },
            mainEntityOfPage: `${SITE}${p}`,
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
              { "@type": "ListItem", position: 2, name: "Guides", item: `${SITE}/guides/` },
              { "@type": "ListItem", position: 3, name: g.h1, item: `${SITE}${p}` },
            ],
          },
        ],
      },
      body: `<nav class="bc"><a href="/">Home</a> › <a href="/guides/">Guides</a> › ${esc(g.h1)}</nav><article><h1>${esc(g.h1)}</h1><p class="mut">Updated ${esc(TODAY)} · Educational only, not investment advice.</p>${g.html}<p style="margin-top:24px"><a class="cta" href="${g.ctaHref}">${esc(g.ctaLabel)}</a></p></article>`,
    }));
  }

  return ["/guides/", ...guides.map((g) => `/guides/${g.slug}/`)];
}

function recapPages() {
  const recapsDir = path.join(ROOT, "public/data/recaps");
  const indexPath = path.join(recapsDir, "index.json");
  if (!fs.existsSync(indexPath)) return { urls: [], items: [] };
  let dates = [];
  try {
    dates = JSON.parse(fs.readFileSync(indexPath, "utf8")).dates || [];
  } catch { return { urls: [], items: [] }; }

  const fmtPct = (n) => `${Number(n) >= 0 ? "+" : ""}${Number(n).toFixed(2)}%`;
  const fmtNum = (n) => Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const loaded = [];
  for (const d of dates) {
    const f = path.join(recapsDir, `${d}.json`);
    if (!fs.existsSync(f)) continue;
    try { loaded.push(JSON.parse(fs.readFileSync(f, "utf8"))); } catch {}
  }

  const urls = ["/recaps/"];
  const items = [];

  write("recaps", layout({
    title: `Daily NIFTY 500 Market Breadth Recaps | ${BRAND}`,
    desc: "Archived end-of-day NIFTY 500 breadth, A/D ratio, sector rotation, and unusual volume recaps stamped with official NSE EOD dates.",
    path: "/recaps/",
    jsonld: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `Daily NIFTY 500 Recaps | ${BRAND}`,
      url: `${SITE}/recaps/`,
      dateModified: TODAY,
    },
    body: `<nav class="bc"><a href="/">Home</a> › Recaps</nav>
<h1>Daily NIFTY 500 Market Breadth Recaps</h1>
<p>Automated, source-stamped end-of-day breadth snapshots from official NSE files. Educational data only, not investment advice. Subscribe via <a href="/feed.xml">RSS feed</a>.</p>
<div class="card"><img src="/recaps/breadth-card.svg" alt="Latest NIFTY 500 Market Breadth Card" style="width:100%;height:auto;border-radius:10px;display:block"></div>
<ul>${loaded.map((r) => {
    const n50 = r.indices?.find((i) => i.key === "NIFTY50");
    const lead = r.topSectors?.[0];
    return `<li style="margin:12px 0"><a href="/recaps/${r.asOf}/" style="font-weight:600">NIFTY 500 Recap — ${esc(r.asOf)}</a><br><span class="note">${r.breadth.adv} adv / ${r.breadth.dec} dec (A/D ${r.breadth.adRatio ?? "—"})${n50 ? ` · Nifty 50 ${fmtNum(n50.close)} (${fmtPct(n50.changePct)})` : ""}${lead ? ` · Leader: ${esc(lead.name)} (${fmtPct(lead.avgChangePct)})` : ""}</span></li>`;
  }).join("")}</ul>`,
  }));

  for (let idx = 0; idx < loaded.length; idx++) {
    const r = loaded[idx];
    const newer = idx > 0 ? loaded[idx - 1] : null;
    const older = idx < loaded.length - 1 ? loaded[idx + 1] : null;
    const p = `/recaps/${r.asOf}/`;
    const b = r.breadth;
    const n50 = r.indices?.find((i) => i.key === "NIFTY50");
    const title = `NIFTY 500 Recap (${r.asOf}): ${b.adv} Adv / ${b.dec} Dec | ${BRAND}`;
    const desc = `End-of-day NIFTY 500 breadth for ${r.asOf}: ${b.adv} advancing, ${b.dec} declining (A/D ${b.adRatio ?? "—"}), ${b.pctAboveSma20 ?? "—"}% above SMA 20.${n50 ? ` Nifty 50 closed at ${fmtNum(n50.close)} (${fmtPct(n50.changePct)}).` : ""}`;
    urls.push(p);
    items.push({ title, desc, link: `${SITE}${p}`, pubDate: new Date(`${r.asOf}T15:30:00+05:30`).toUTCString() });

    const anomaliesHtml = Array.isArray(r.anomalies) && r.anomalies.length
      ? `<h2>Session Takeaways</h2><div class="card"><ul style="margin:0;padding-left:18px">${r.anomalies.map((a) => `<li>${esc(a)}</li>`).join("")}</ul></div>`
      : "";
    const sectorsHtml = (Array.isArray(r.topSectors) && r.topSectors.length) || (Array.isArray(r.bottomSectors) && r.bottomSectors.length)
      ? `<h2>Sector Rotation</h2><div class="card"><table><tr><th>Group</th><th>Avg Move</th><th>Advancing</th></tr>${(r.topSectors || []).map((sec) => `<tr><td><a href="/sectors/${esc(sec.slug)}/">${esc(sec.name)}</a> <span class="note">(Leading)</span></td><td>${fmtPct(sec.avgChangePct)}</td><td>${Number(sec.advPct).toFixed(0)}%</td></tr>`).join("")}${(r.bottomSectors || []).map((sec) => `<tr><td><a href="/sectors/${esc(sec.slug)}/">${esc(sec.name)}</a> <span class="note">(Lagging)</span></td><td>${fmtPct(sec.avgChangePct)}</td><td>${Number(sec.advPct).toFixed(0)}%</td></tr>`).join("")}</table></div>`
      : "";
    const volHtml = Array.isArray(r.volumeSpikes) && r.volumeSpikes.length
      ? `<h2>Unusual Volume Spikes</h2><div class="card"><table><tr><th>Stock</th><th>Day %</th><th>Vol vs 20D Avg</th></tr>${r.volumeSpikes.map((v) => `<tr><td><a href="/stocks/${esc(v.slug)}/"><strong>${esc(v.symbol)}</strong></a><br><span class="note">${esc(v.industry || "")}</span></td><td>${fmtPct(v.changePct)}</td><td>${Number(v.volRatio).toFixed(2)}×</td></tr>`).join("")}</table></div>`
      : "";
    const pagerHtml = (older || newer)
      ? `<nav class="card" aria-label="Recap navigation" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px">${older ? `<a href="/recaps/${older.asOf}/">← Previous recap (${esc(older.asOf)})</a>` : `<span></span>`}${newer ? `<a href="/recaps/${newer.asOf}/">Next recap (${esc(newer.asOf)}) →</a>` : `<span></span>`}</nav>`
      : "";

    const body = `<nav class="bc"><a href="/">Home</a> › <a href="/recaps/">Recaps</a> › ${esc(r.asOf)}</nav>
<article>
<h1>NIFTY 500 Market Breadth Recap — ${esc(r.asOf)}</h1>
<p class="note">As of ${esc(r.asOf)}, ${esc(r.asOfTimeIst || "15:30 IST")} · Source: ${esc(r.source || "NSE end-of-day files")} · Educational data only.</p>
<div class="card"><img src="/recaps/breadth-card.svg" alt="NIFTY 500 Breadth Card for ${esc(r.asOf)}" style="width:100%;height:auto;border-radius:10px;display:block"></div>
${anomaliesHtml}
<div class="card"><table>
<tr><th>Advancing / Declining</th><td>${b.adv} (${b.advPct}%) / ${b.dec}</td></tr>
<tr><th>Advance-Decline Ratio</th><td>${b.adRatio ?? "—"}</td></tr>
<tr><th>Above SMA 20 / SMA 50</th><td>${b.pctAboveSma20 ?? "—"}% / ${b.pctAboveSma50 ?? "—"}%</td></tr>
<tr><th>Near 52W High / Low (3%)</th><td>${b.nearHigh52Count} / ${b.nearLow52Count}</td></tr>
</table></div>
<h2>Key Indices</h2>
<div class="card"><table>${(r.indices || []).map((i) => `<tr><td>${esc(i.label)}</td><td>${fmtNum(i.close)}</td><td>${fmtPct(i.changePct)}</td></tr>`).join("")}</table></div>
${sectorsHtml}
<h2>Top 5 Session Gainers</h2>
<ul class="grid">${(r.gainers || []).map((g) => `<li><a href="/stocks/${g.slug}/">${esc(g.symbol)} (${fmtPct(g.changePct)})</a></li>`).join("")}</ul>
<h2>Top 5 Session Decliners</h2>
<ul class="grid">${(r.losers || []).map((l) => `<li><a href="/stocks/${l.slug}/">${esc(l.symbol)} (${fmtPct(l.changePct)})</a></li>`).join("")}</ul>
${volHtml}
<p style="margin-top:20px"><a class="cta" href="/heatmap/">Explore Interactive Heatmap</a></p>
${pagerHtml}
${shareBar(`NIFTY 500 Breadth (${r.asOf}): ${b.adv} adv / ${b.dec} dec (A/D ${b.adRatio ?? "—"}) — Caveat Emptor`, `${SITE}${p}`)}
</article>`;

    write(`recaps/${r.asOf}`, layout({
      title,
      desc,
      path: p,
      jsonld: {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Article",
            headline: `NIFTY 500 Market Breadth Recap — ${r.asOf}`,
            description: desc,
            datePublished: r.asOf,
            dateModified: r.asOf,
            author: [{ "@type": "Organization", name: BRAND }],
            publisher: { "@type": "Organization", name: BRAND },
            mainEntityOfPage: `${SITE}${p}`,
          },
          crumbs([["Home", "/"], ["Recaps", "/recaps/"], [r.asOf, p]]),
        ],
      },
      body,
    }));
  }

  return { urls, items };
}

function writeRssFeed(recapItems, guideUrls) {
  const guideEntries = guideUrls
    .filter((u) => u !== "/guides/")
    .map((u) => ({
      title: u.split("/").filter(Boolean).pop().replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) + ` | ${BRAND}`,
      desc: `Educational NIFTY 500 research guide on ${BRAND}.`,
      link: `${SITE}${u}`,
      pubDate: new Date(`${TODAY}T10:00:00+05:30`).toUTCString(),
    }));
  const all = [...recapItems, ...guideEntries].slice(0, 30);
  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(BRAND)} — NIFTY 500 Daily Recaps &amp; Guides</title>
    <link>${SITE}/</link>
    <atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml" />
    <description>Source-stamped NIFTY 500 market breadth recaps and plain-language Indian equity research guides.</description>
    <language>en-in</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${all.map((it) => `    <item>
      <title>${esc(it.title)}</title>
      <link>${it.link}</link>
      <guid isPermaLink="true">${it.link}</guid>
      <description>${esc(it.desc)}</description>
      <pubDate>${it.pubDate}</pubDate>
    </item>`).join("\n")}
  </channel>
</rss>
`;
  fs.writeFileSync(path.join(DIST, "feed.xml"), rss, "utf8");
}

function toolPages() {
  const p = "/tools/position-size-calculator/";
  const title = `ATR Position Size Calculator (India, ₹) | ${BRAND}`;
  const desc = "Free, instant ATR-based position size calculator for Indian stocks (NSE). Enter capital, risk %, entry price, and ATR(14) to compute share quantity, stop distance, and capital allocation.";
  const faqs = [
    ["How is ATR position size calculated?", "Risk Amount = Capital × Risk %. Stop Distance = ATR(14) × ATR Multiplier. Quantity = floor(Risk Amount ÷ Stop Distance)."],
    ["Why use ATR instead of a fixed percentage stop?", "Average True Range adapts to each stock's actual daily volatility including overnight gaps—calm large-caps get larger share counts while volatile mid-caps get smaller ones."],
    ["Is this calculator stored or sent to a server?", "No. Everything runs 100% locally in your browser with zero login and zero data uploaded."],
    ["Is this investment advice?", "No. This is an educational risk-sizing tool only, not SEBI-registered investment advice."],
  ];

  const calcCss = `.ce-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin:12px 0}.ce-field label{display:block;font-size:13px;color:var(--mut);margin-bottom:6px;font-weight:600}.ce-field input,.ce-field select{width:100%;padding:10px 12px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--fg);font:600 15px Inter,system-ui,sans-serif}.ce-out{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-top:16px}.ce-stat{background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:12px 14px}.ce-stat span{display:block;font-size:12px;color:var(--mut);text-transform:uppercase;letter-spacing:.04em}.ce-stat strong{display:block;margin-top:4px;font-size:19px;color:var(--fg)}.ce-stat.primary strong{color:var(--acc);font-size:22px}`;

  write("tools/position-size-calculator", layout({
    title,
    desc,
    path: p,
    jsonld: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebApplication",
          name: "ATR Position Size Calculator",
          url: `${SITE}${p}`,
          applicationCategory: "FinanceApplication",
          operatingSystem: "Web",
          inLanguage: "en-IN",
          isAccessibleForFree: true,
          offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
          description: desc,
        },
        crumbs([["Home", "/"], ["Tools", "/tools/"], ["ATR Position Size Calculator", p]]),
        {
          "@type": "FAQPage",
          mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
        },
      ],
    },
    body: `<style>${calcCss}</style>
<nav class="bc"><a href="/">Home</a> › <a href="/tools/">Tools</a> › ATR Position Size Calculator</nav>
<h1>ATR Position Size Calculator (India, ₹)</h1>
<p>Size any simulated NSE equity idea to a fixed percentage risk budget using <strong>Average True Range (ATR)</strong>. Runs 100% locally in your browser — no login, no ads, no data uploaded.</p>
<div class="card">
  <div class="ce-grid">
    <div class="ce-field"><label for="calc-capital">Simulated Capital (₹)</label><input id="calc-capital" type="number" min="0" step="1000" value="500000"></div>
    <div class="ce-field"><label for="calc-risk">Risk per Idea (%)</label><input id="calc-risk" type="number" min="0.1" max="10" step="0.1" value="1"></div>
    <div class="ce-field"><label for="calc-entry">Entry Price (₹)</label><input id="calc-entry" type="number" min="0.05" step="0.05" value="1250"></div>
    <div class="ce-field"><label for="calc-atr">ATR (14) in ₹</label><input id="calc-atr" type="number" min="0.05" step="0.05" value="35"></div>
    <div class="ce-field"><label for="calc-mult">ATR Multiplier</label><input id="calc-mult" type="number" min="0.5" max="10" step="0.25" value="2"></div>
    <div class="ce-field"><label for="calc-dir">Direction</label><select id="calc-dir"><option value="long">Long (Reference Stop Below)</option><option value="short">Short (Reference Stop Above)</option></select></div>
  </div>
  <div class="ce-out">
    <div class="ce-stat primary"><span>Suggested Quantity</span><strong id="out-qty">—</strong></div>
    <div class="ce-stat"><span>Position Value</span><strong id="out-value">—</strong></div>
    <div class="ce-stat"><span>Reference Stop Price</span><strong id="out-stop">—</strong></div>
    <div class="ce-stat"><span>Actual Risk at Stop</span><strong id="out-risk">—</strong></div>
    <div class="ce-stat"><span>Stop Distance</span><strong id="out-dist">—</strong></div>
    <div class="ce-stat"><span>2R Reference Level</span><strong id="out-r2">—</strong></div>
  </div>
</div>
<h2>Formula</h2>
<div class="card"><p><code>Quantity = floor((Capital × Risk %) ÷ (ATR × Multiplier))</code></p><p class="note">Note: Overnight gaps in NSE cash equities can fill below any theoretical stop price. Always factor statutory charges (STT, GST, stamp duty, brokerage) and slippage.</p></div>
<h2>Frequently Asked Questions</h2>
${faqs.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}
<p style="margin-top:24px"><a class="cta" href="/portfolio">Open Browser-Local Paper Portfolio</a> <a href="/guides/atr-position-sizing-india/" style="margin-left:12px">Read the ATR Sizing Guide →</a></p>
<script src="/tools/position-size-calculator.js" defer></script>`,
  }));

  const pStt = "/tools/stt-calculator/";
  const sttTitle = `NSE Delivery Brokerage & STT Calculator (GST, Stamp Duty) | ${BRAND}`;
  const sttDesc = "Free NSE equity delivery charge calculator in ₹. Instantly compute brokerage, STT, exchange transaction charges, SEBI fee, stamp duty, 18% GST, breakeven, and net P&L.";
  const sttFaqs = [
    ["What charges apply to NSE equity delivery trades?", "Brokerage (often 0% at discount brokers), STT (0.1% on buy and sell), NSE exchange transaction charges, SEBI turnover fee (₹10/crore), stamp duty (0.015% on buy side), and 18% GST on brokerage, exchange fees, and SEBI fees."],
    ["Does this calculator include DP charges?", "DP (depository participant) charges vary by broker on sell transactions and are not included in this statutory estimate. Check your broker's tariff sheet."],
    ["Are statutory rates guaranteed?", "Rates shown are indicative NSE cash-delivery defaults for educational estimates. Always verify against your broker contract note."],
  ];

  write("tools/stt-calculator", layout({
    title: sttTitle,
    desc: sttDesc,
    path: pStt,
    jsonld: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebApplication",
          name: "NSE Delivery Charge & STT Calculator",
          url: `${SITE}${pStt}`,
          applicationCategory: "FinanceApplication",
          operatingSystem: "Web",
          inLanguage: "en-IN",
          isAccessibleForFree: true,
          offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
          description: sttDesc,
        },
        crumbs([["Home", "/"], ["Tools", "/tools/"], ["STT & Delivery Calculator", pStt]]),
        {
          "@type": "FAQPage",
          mainEntity: sttFaqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
        },
      ],
    },
    body: `<style>${calcCss}</style>
<nav class="bc"><a href="/">Home</a> › <a href="/tools/">Tools</a> › STT &amp; Delivery Calculator</nav>
<h1>NSE Delivery Charge &amp; STT Calculator (₹)</h1>
<p>Estimate the real cost of an NSE equity delivery trade — brokerage, STT, exchange fees, SEBI fee, stamp duty, and 18% GST — 100% locally in your browser.</p>
<div class="card">
  <div class="ce-grid">
    <div class="ce-field"><label for="stt-buy">Buy Price (₹)</label><input id="stt-buy" type="number" min="0" step="0.05" value="1000"></div>
    <div class="ce-field"><label for="stt-sell">Sell Price (₹)</label><input id="stt-sell" type="number" min="0" step="0.05" value="1050"></div>
    <div class="ce-field"><label for="stt-qty">Quantity (Shares)</label><input id="stt-qty" type="number" min="1" step="1" value="100"></div>
    <div class="ce-field"><label for="stt-brok">Brokerage (% per leg)</label><input id="stt-brok" type="number" min="0" max="5" step="0.01" value="0"></div>
    <div class="ce-field"><label for="stt-dp">DP Charge (₹ sell side)</label><input id="stt-dp" type="number" min="0" max="100" step="0.01" value="15.93"></div>
  </div>
  <div class="ce-out">
    <div class="ce-stat primary"><span>Net P&amp;L (after charges)</span><strong id="stt-out-net">—</strong></div>
    <div class="ce-stat"><span>Gross P&amp;L</span><strong id="stt-out-gross">—</strong></div>
    <div class="ce-stat"><span>Total Charges</span><strong id="stt-out-total">—</strong></div>
    <div class="ce-stat"><span>Points to Breakeven</span><strong id="stt-out-be">—</strong></div>
  </div>
  <table style="margin-top:16px">
    <tr><th>Brokerage</th><td id="stt-out-brok">—</td></tr>
    <tr><th>STT (0.1% buy + sell)</th><td id="stt-out-stt">—</td></tr>
    <tr><th>NSE Exchange Charges</th><td id="stt-out-exch">—</td></tr>
    <tr><th>SEBI Turnover Fee</th><td id="stt-out-sebi">—</td></tr>
    <tr><th>Stamp Duty (0.015% buy)</th><td id="stt-out-stamp">—</td></tr>
    <tr><th>GST (18%)</th><td id="stt-out-gst">—</td></tr>
    <tr><th>DP Charge (sell side, incl. GST)</th><td id="stt-out-dp">—</td></tr>
  </table>
  <p class="note" style="margin-top:12px">Indicative statutory rates for educational estimates only; default DP charge ₹15.93 (editable).</p>
</div>
<h2>Frequently Asked Questions</h2>
${sttFaqs.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}
<p style="margin-top:24px"><a class="cta" href="/evidence">See Cost-Adjusted Backtests</a> <a href="/guides/indian-stock-backtest-costs-stt-gst/" style="margin-left:12px">Read the Backtest Costs Guide →</a></p>
<script src="/tools/stt-calculator.js" defer></script>`,
  }));

  const pEmbed = "/tools/embed/";
  const htmlSnippet = `<a href="${SITE}/recaps/" target="_blank" rel="noopener"><img src="${SITE}/recaps/breadth-card.svg" alt="NIFTY 500 Market Breadth — Caveat Emptor" width="600" style="max-width:100%;height:auto;border-radius:12px" /></a>\n<p style="font-size:12px">Source: <a href="${SITE}/" target="_blank" rel="noopener">Caveat Emptor</a> (NSE EOD, educational only)</p>`;
  const mdSnippet = `[![NIFTY 500 Market Breadth](${SITE}/recaps/breadth-card.svg)](${SITE}/recaps/)\n*Source: [Caveat Emptor](${SITE}/) — free NIFTY 500 breadth & quote provenance*`;

  write("tools/embed", layout({
    title: `Embed NIFTY 500 Breadth Card | ${BRAND}`,
    desc: "Free, auto-updating 1200x675 NIFTY 500 market breadth card (SVG) to embed in blogs, newsletters, or GitHub READMEs.",
    path: pEmbed,
    jsonld: { "@context": "https://schema.org", "@type": "WebPage", name: `Embed Breadth Card | ${BRAND}`, url: `${SITE}${pEmbed}` },
    body: `<nav class="bc"><a href="/">Home</a> › <a href="/tools/">Tools</a> › Embed Breadth Card</nav>
<h1>Embed the Daily NIFTY 500 Breadth Card</h1>
<p>Drop this free, auto-updating SVG card into any blog, newsletter, docs site, or GitHub README. Updated every weekday after market close from official NSE EOD files.</p>
<div class="card"><img src="/recaps/breadth-card.svg" alt="NIFTY 500 Breadth Card preview" style="width:100%;height:auto;border-radius:10px;display:block"></div>
<h2>HTML Snippet</h2>
<div class="card"><pre id="embed-html" style="white-space:pre-wrap;word-break:break-word;margin:0;font-size:13px">${esc(htmlSnippet)}</pre><p style="margin:12px 0 0"><button class="cta" type="button" data-copy-target="embed-html" style="border:0;cursor:pointer">Copy HTML</button></p></div>
<h2>Markdown Snippet (GitHub README / Substack / Notion)</h2>
<div class="card"><pre id="embed-md" style="white-space:pre-wrap;word-break:break-word;margin:0;font-size:13px">${esc(mdSnippet)}</pre><p style="margin:12px 0 0"><button class="cta" type="button" data-copy-target="embed-md" style="border:0;cursor:pointer">Copy Markdown</button></p></div>
<script src="/tools/embed.js" defer></script>`,
  }));

  const pPro = "/pro/";
  const proCss = `
.ce-pro-hero{background:radial-gradient(120% 90% at 15% 0%,rgba(212,175,106,.16),rgba(13,23,36,.92) 55%,#070b12 100%);border:1px solid rgba(212,175,106,.38);border-radius:18px;padding:30px 26px;margin:18px 0;position:relative;overflow:hidden}
.ce-pro-kicker{display:inline-flex;align-items:center;gap:8px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#f3d9a4;font-weight:700;padding:5px 12px;border:1px solid rgba(212,175,106,.4);border-radius:999px;background:rgba(212,175,106,.08)}
.ce-pro-h1{font-size:clamp(1.85rem,4.5vw,2.65rem);line-height:1.12;margin:16px 0 10px;color:#eef4fa}
.ce-pro-h1 em{font-style:normal;background:linear-gradient(90deg,#d4af6a,#f7e5bc,#d4af6a);-webkit-background-clip:text;background-clip:text;color:transparent}
.ce-pro-sub{color:#b7c5d6;max-width:640px;margin:0 0 20px;font-size:16px}
.ce-pro-perks{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin:20px 0}
.ce-perk{background:rgba(7,11,18,.68);border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:14px 16px}
.ce-perk strong{display:block;color:#f3d9a4;font-size:15px;margin-bottom:4px}
.ce-perk span{color:#9fb0c4;font-size:14px;line-height:1.5}
.ce-offer-box{background:rgba(7,11,18,.82);border:1px solid rgba(212,175,106,.32);border-radius:14px;padding:20px;margin-top:18px}
.ce-offer-row{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}
.ce-offer-row input[type=email]{flex:1 1 240px;min-width:0;padding:12px 14px;border-radius:10px;border:1px solid rgba(212,175,106,.35);background:#0a111c;color:#eef4fa;font:500 15px Inter,system-ui,sans-serif}
.ce-gold-btn{padding:12px 22px;border-radius:10px;border:0;background:linear-gradient(90deg,#d4af6a,#f3d9a4);color:#070b12;font:700 15px Inter,system-ui,sans-serif;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
.ce-gold-btn:hover{filter:brightness(1.06)}
.ce-checks{display:flex;flex-wrap:wrap;gap:12px 18px;margin-top:10px;font-size:13px;color:#c7d4e2}
.ce-checks label{display:inline-flex;align-items:center;gap:6px;cursor:pointer}
.ce-status{margin-top:14px;padding:14px 16px;border-radius:10px;border:1px solid rgba(61,220,151,.35);background:rgba(61,220,151,.08);color:#d6f7e8;font-size:14px}
.ce-trust{display:flex;flex-wrap:wrap;gap:16px;margin-top:14px;font-size:13px;color:#94a7ba}`;

  write("pro", layout({
    title: `Founding Member Access — Free Early Beta | ${BRAND}`,
    desc: "Claim one of 250 Founding Member spots on Caveat Emptor: ₹0 today, no card required. Early free beta access to instant Telegram alerts, cloud-synced watchlists, and CSV backtest exports.",
    path: pPro,
    jsonld: {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebPage", name: `Founding Member Access | ${BRAND}`, url: `${SITE}${pPro}`, dateModified: TODAY },
        crumbs([["Home", "/"], ["Founding Access", pPro]]),
      ],
    },
    body: `<style>${proCss}</style>
<nav class="bc"><a href="/">Home</a> › <a href="/tools/">Tools</a> › Founding Access</nav>
<section class="ce-pro-hero">
  <span class="ce-pro-kicker">Limited to 250 Founding Members · ₹0 Today</span>
  <h1 class="ce-pro-h1">Lock In <em>Lifetime Founding Perks</em> Before Pro Launches</h1>
  <p class="ce-pro-sub">Everything live on Caveat Emptor stays free forever. Founding Members get <strong>free early beta access</strong> to upcoming power-user workflows — and keep a permanent Founding Member rate if we ever introduce a paid tier.</p>

  <div class="ce-pro-perks">
    <div class="ce-perk">
      <strong>Instant Telegram &amp; Email Alerts</strong>
      <span>Set triggers for SMA20/50 crosses, 2.5× volume spikes, and 52-week highs across the NIFTY 500.</span>
    </div>
    <div class="ce-perk">
      <strong>Cloud-Synced Watchlists &amp; Journal</strong>
      <span>Keep your paper portfolio, risk notes, and watchlists synced safely across phone and desktop.</span>
    </div>
    <div class="ce-perk">
      <strong>Full CSV &amp; PDF Backtest Exports</strong>
      <span>Download clean walk-forward reports with editable STT, GST, stamp duty, brokerage &amp; slippage presets.</span>
    </div>
    <div class="ce-perk">
      <strong>Lifetime Early-Bird Lock</strong>
      <span>Zero payment today, zero credit card. First 250 members receive Founding status permanently.</span>
    </div>
  </div>

  <div class="ce-offer-box">
    <strong style="font-size:15px;color:#eef4fa">Reserve your Founding Member spot — ₹0, no card required</strong>
    <form id="ce-waitlist-form">
      <div class="ce-checks">
        <label><input type="checkbox" name="ce-perk" value="Telegram/Email Alerts" checked> Instant Alerts</label>
        <label><input type="checkbox" name="ce-perk" value="Cloud Sync" checked> Cloud Sync</label>
        <label><input type="checkbox" name="ce-perk" value="CSV/PDF Backtest Exports"> Backtest Exports</label>
        <label><input type="checkbox" name="ce-perk" value="Priority Intraday Feed"> Priority Feed</label>
      </div>
      <div class="ce-offer-row">
        <input id="ce-waitlist-email" type="email" placeholder="you@example.com" required autocomplete="email">
        <button id="ce-waitlist-btn" class="ce-gold-btn" type="submit">Claim Free Founding Spot</button>
      </div>
    </form>
    <div id="ce-waitlist-status" class="ce-status" hidden>
      <div><strong>You're on the local reservation list</strong> (<span id="ce-waitlist-saved-email"></span>).</div>
      <div style="margin-top:8px">To lock your Founding spot in our founder inbox (zero spam, 1-click): <a id="ce-waitlist-mail" class="ce-gold-btn" style="padding:8px 14px;font-size:13px;margin-left:6px" href="mailto:alllovevidit@gmail.com">Confirm via Email →</a></div>
    </div>
    <div class="ce-trust">
      <span>✓ ₹0 today — no payment required</span>
      <span>✓ No spam, no stock tips</span>
      <span>✓ Core desk remains free forever</span>
    </div>
  </div>
</section>
<div class="card">
  <h2>Our Promise</h2>
  <p>Caveat Emptor is not SEBI-registered and will never sell buy/sell calls or target prices. Future optional Pro tools focus strictly on software speed, automation alerts, cloud sync, and research exports — with honest data provenance on every quote.</p>
</div>
<script src="/tools/founding-waitlist.js" defer></script>`,
  }));

  write("tools", layout({
    title: `Free Indian Market Research Tools | ${BRAND}`,
    desc: "Free, browser-local tools for Indian retail investors including the ATR Position Size Calculator (₹), NSE Delivery STT Calculator, and embeddable NIFTY 500 breadth card.",
    path: "/tools/",
    jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: `Free Research Tools | ${BRAND}`, url: `${SITE}/tools/` },
    body: `<nav class="bc"><a href="/">Home</a> › Tools</nav>
<h1>Free Indian Market Research Tools</h1>
<p>Browser-local utilities built for disciplined, source-aware equity research. Zero login required.</p>
<div class="card" style="border-color:rgba(212,175,106,.45);background:linear-gradient(120deg,rgba(212,175,106,.11),var(--card) 55%)"><h2><a href="/pro/" style="color:#f3d9a4">Founding Member Access — ₹0 Today (First 250 Spots)</a></h2><p>Free early beta access to instant Telegram alerts, cloud-synced watchlists, and CSV backtest exports. No credit card required.</p><p style="margin:10px 0 0"><a class="cta" href="/pro/" style="background:linear-gradient(90deg,#d4af6a,#f3d9a4);color:#070b12">Claim Founding Spot →</a></p></div>
<div class="card"><h2><a href="/tools/position-size-calculator/">ATR Position Size Calculator (₹)</a></h2><p>Volatility-adjusted share quantity, reference stop distance, and capital allocation using ATR(14).</p></div>
<div class="card"><h2><a href="/tools/stt-calculator/">NSE Delivery Charge &amp; STT Calculator (₹)</a></h2><p>Compute brokerage, STT, exchange fees, SEBI fee, stamp duty, 18% GST, breakeven, and net P&amp;L.</p></div>
<div class="card"><h2><a href="/tools/embed/">Embed Daily Breadth Card</a></h2><p>Free copy-paste HTML &amp; Markdown card for blogs, newsletters, and GitHub READMEs.</p></div>
<div class="card"><h2><a href="/lists/">Daily NIFTY 500 Market Lists</a></h2><p>Auto-updated scans for near 52-week highs/lows, unusual volume, above SMA(50), and RSI(14) extremes.</p></div>
<div class="card"><h2><a href="/recaps/">Daily NIFTY 500 Recaps</a></h2><p>Source-stamped end-of-day breadth snapshots and sector rotation logs.</p></div>
<div class="card"><h2><a href="/portfolio">Paper Portfolio Risk Manager</a></h2><p>Track simulated paper holdings and trailing exits locally in your browser.</p></div>
<div class="card"><h2><a href="/heatmap">NIFTY 500 Sector Heatmap</a></h2><p>Interactive treemap of all 500 constituents grouped by industry.</p></div>`,
  }));

  return ["/tools/", p, pStt, pEmbed, pPro];
}

function listPages() {
  const hasNum = (v) => typeof v === "number" && Number.isFinite(v);
  const rows = stocks
    .map((s) => {
      const v = SNAPSHOT.symbols?.[s.symbol];
      if (!v || !hasNum(v.close) || v.close <= 0) return null;
      const volRatio = hasNum(v.volume) && hasNum(v.avgVol20) && v.avgVol20 > 0 ? v.volume / v.avgVol20 : null;
      const distHigh = hasNum(v.h52) && v.h52 > 0 ? ((v.h52 - v.close) / v.h52) * 100 : null;
      const distLow = hasNum(v.l52) && v.l52 > 0 ? ((v.close - v.l52) / v.l52) * 100 : null;
      return {
        ...s,
        close: v.close,
        changePct: hasNum(v.changePct) ? v.changePct : 0,
        volRatio,
        sma50: hasNum(v.sma50) ? v.sma50 : null,
        rsi14: hasNum(v.rsi14) ? v.rsi14 : null,
        h52: hasNum(v.h52) ? v.h52 : null,
        l52: hasNum(v.l52) ? v.l52 : null,
        distHigh,
        distLow,
      };
    })
    .filter(Boolean);

  const fmtPct = (n) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
  const renderTable = (items, extraHeader, extraCell) => items.length === 0
    ? `<div class="card"><p>No NIFTY 500 stocks currently match this filter as of ${esc(AS_OF_LABEL)}.</p></div>`
    : `<div class="card"><table><tr><th>Stock</th><th>Close</th><th>Day %</th><th>${esc(extraHeader)}</th></tr>${items.map((x) => `<tr><td><a href="/stocks/${x.slug}/"><strong>${esc(x.symbol)}</strong></a><br><span class="note">${esc(x.industry)}</span></td><td>₹${x.close.toFixed(2)}</td><td>${fmtPct(x.changePct)}</td><td>${extraCell(x)}</td></tr>`).join("")}</table></div>`;

  const nearHigh = rows.filter((r) => r.distHigh !== null && r.distHigh <= 3).sort((a, b) => a.distHigh - b.distHigh).slice(0, 60);
  const nearLow = rows.filter((r) => r.distLow !== null && r.distLow <= 3).sort((a, b) => a.distLow - b.distLow).slice(0, 60);
  const highVol = rows.filter((r) => r.volRatio !== null && r.volRatio >= 2).sort((a, b) => b.volRatio - a.volRatio).slice(0, 60);
  const aboveSma50 = rows.filter((r) => r.sma50 !== null && r.close > r.sma50).sort((a, b) => b.changePct - a.changePct).slice(0, 80);
  const rsiHigh = rows.filter((r) => r.rsi14 !== null && r.rsi14 >= 70).sort((a, b) => b.rsi14 - a.rsi14).slice(0, 40);
  const rsiLow = rows.filter((r) => r.rsi14 !== null && r.rsi14 <= 30).sort((a, b) => a.rsi14 - b.rsi14).slice(0, 40);

  const defs = [
    ["near-52-week-high", "Stocks Near 52-Week High (NIFTY 500)", `${nearHigh.length} NIFTY 500 stocks trading within 3% of their 52-week high as of ${AS_OF_LABEL}. Descriptive snapshot only.`, renderTable(nearHigh, "From 52W High", (x) => `-${x.distHigh.toFixed(2)}% (₹${x.h52.toFixed(2)})`)],
    ["near-52-week-low", "Stocks Near 52-Week Low (NIFTY 500)", `${nearLow.length} NIFTY 500 stocks trading within 3% of their 52-week low as of ${AS_OF_LABEL}. Descriptive snapshot only.`, renderTable(nearLow, "Above 52W Low", (x) => `+${x.distLow.toFixed(2)}% (₹${x.l52.toFixed(2)})`)],
    ["unusual-volume", "Unusual Volume Stocks Today (NSE / NIFTY 500)", `${highVol.length} NIFTY 500 stocks trading at 2× or more of their 20-day average volume as of ${AS_OF_LABEL}.`, renderTable(highVol, "Vol vs 20D Avg", (x) => `${x.volRatio.toFixed(2)}×`)],
    ["above-sma-50", "NIFTY 500 Stocks Above 50-Day SMA", `Stocks closing above their 50-day simple moving average as of ${AS_OF_LABEL} (${aboveSma50.length} shown).`, renderTable(aboveSma50, "SMA (50)", (x) => `₹${x.sma50.toFixed(2)}`)],
    ["rsi-extremes", "RSI(14) Extremes in NIFTY 500 (≥70 / ≤30)", `Descriptive list of NIFTY 500 stocks with RSI(14) ≥ 70 (${rsiHigh.length}) or ≤ 30 (${rsiLow.length}) as of ${AS_OF_LABEL}. Not buy/sell signals.`, `<h2>RSI(14) ≥ 70 (${rsiHigh.length})</h2>${renderTable(rsiHigh, "RSI (14)", (x) => x.rsi14.toFixed(2))}<h2>RSI(14) ≤ 30 (${rsiLow.length})</h2>${renderTable(rsiLow, "RSI (14)", (x) => x.rsi14.toFixed(2))}`],
  ];

  const urls = ["/lists/"];
  write("lists", layout({
    title: `Daily NIFTY 500 Market Lists & Scans (${AS_OF_LABEL}) | ${BRAND}`,
    desc: `Auto-updated NSE / NIFTY 500 stock lists as of ${AS_OF_LABEL}: near 52-week highs, near 52-week lows, unusual volume, above 50-day SMA, and RSI(14) extremes.`,
    path: "/lists/",
    jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: `NIFTY 500 Market Lists | ${BRAND}`, url: `${SITE}/lists/`, dateModified: TODAY },
    body: `<nav class="bc"><a href="/">Home</a> › Lists</nav>
<h1>Daily NIFTY 500 Market Lists</h1>
<p>Auto-updated from official NSE end-of-day files (as of ${esc(AS_OF_LABEL)}). Descriptive scans only, not investment advice.</p>
${defs.map(([slugName, h1, d]) => `<div class="card"><h2><a href="/lists/${slugName}/">${esc(h1)}</a></h2><p>${esc(d)}</p></div>`).join("")}`,
  }));

  for (const [slugName, h1, d, tableHtml] of defs) {
    const p = `/lists/${slugName}/`;
    urls.push(p);
    write(`lists/${slugName}`, layout({
      title: `${h1} — ${AS_OF_LABEL} | ${BRAND}`,
      desc: d,
      path: p,
      jsonld: {
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "CollectionPage", name: h1, url: `${SITE}${p}`, description: d, dateModified: TODAY },
          crumbs([["Home", "/"], ["Lists", "/lists/"], [h1, p]]),
        ],
      },
      body: `<nav class="bc"><a href="/">Home</a> › <a href="/lists/">Lists</a> › ${esc(h1)}</nav>
<h1>${esc(h1)}</h1>
<p>${esc(d)}</p>
${tableHtml}
<p style="margin-top:20px"><a class="cta" href="/screener">Open Full Interactive Screener</a></p>`,
    }));
  }

  return urls;
}

if (!fs.existsSync(DIST)) { console.error("dist/ not found. Run `vite build` first."); process.exit(1); }
appRoutePages();
trustPages();
stocks.forEach(stockPage); Object.values(sectors).forEach(sectorPage); indexPages();
const guideUrls = guidePages();
const toolUrls = toolPages();
const listUrls = listPages();
const { urls: recapUrls, items: recapItems } = recapPages();
writeRssFeed(recapItems, [...guideUrls, ...toolUrls, ...listUrls]);

const urls = [
  "/",
  "/markets/",
  "/top-movers/",
  "/heatmap/",
  "/screener/",
  "/charts/",
  "/portfolio/",
  "/evidence/",
  "/news/",
  "/about/",
  "/team/",
  "/privacy/",
  ...guideUrls,
  ...toolUrls,
  ...listUrls,
  ...recapUrls,
  "/stocks/",
  "/sectors/",
  ...Object.keys(sectors).map((k) => `/sectors/${k}/`),
  ...stocks.map((s) => `/stocks/${s.slug}/`),
];
fs.writeFileSync(path.join(DIST, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${TODAY}</lastmod></url>`).join("\n")}\n</urlset>\n`);
fs.writeFileSync(path.join(DIST, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`SEO: ${stocks.length} stock pages, ${Object.keys(sectors).length} sector pages, ${guideUrls.length - 1} guides, ${recapItems.length} recaps, ${urls.length} sitemap URLs, feed.xml -> ${SITE}`);
