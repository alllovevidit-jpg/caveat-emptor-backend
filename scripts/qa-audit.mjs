#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const FRONTEND = path.join(ROOT, "frontend");
const REPORT_PATH = path.join(ROOT, "docs/qa/report.md");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9245;
const BASE_URL = "http://127.0.0.1:4195";

fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });

async function waitForUrl(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.consoleErrors = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve);
      this.ws.addEventListener("error", reject);
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        this.consoleErrors.push(msg.params?.exceptionDetails?.text || "exception");
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        this.consoleErrors.push(msg.params.args?.map((a) => a.value || a.description).join(" "));
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    this.ws.close();
  }
}

const preview = spawn("./node_modules/.bin/vite", ["preview", "--port", "4195", "--strictPort", "--host", "127.0.0.1"], {
  cwd: FRONTEND,
  stdio: "ignore",
});

const userDataDir = "/tmp/signaldesk-qa-profile";
fs.mkdirSync(userDataDir, { recursive: true });
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${userDataDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "about:blank",
  ],
  { stdio: "ignore" },
);

const ROUTES = [
  "/",
  "/markets",
  "/top-movers",
  "/heatmap",
  "/screener",
  "/charts/RELIANCE",
  "/charts/NIFTY50",
  "/portfolio",
  "/evidence",
  "/news",
  "/data-health",
  "/about",
];

const VIEWPORTS = [
  { w: 1440, h: 900, mobile: false },
  { w: 390, h: 844, mobile: true },
];

const results = [];
let failures = 0;

try {
  await waitForUrl(`${BASE_URL}/`);
  const listRes = await waitForUrl(`http://127.0.0.1:${PORT}/json/list`);
  const targets = await listRes.json();
  const pageTarget = targets.find((t) => t.type === "page") || targets[0];
  const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);

  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");

  for (const vp of VIEWPORTS) {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: vp.w,
      height: vp.h,
      deviceScaleFactor: vp.mobile ? 2 : 1,
      mobile: vp.mobile,
    });
    for (const route of ROUTES) {
      cdp.consoleErrors = [];
      await cdp.send("Page.navigate", { url: `${BASE_URL}${route}` });
      await new Promise((r) => setTimeout(r, 500));
      let v = { overflowPx: 0, h1Count: 0, hasSidebar: false, bodyLen: 0 };
      for (let attempt = 0; attempt < 25; attempt++) {
        const { result } = await cdp.send("Runtime.evaluate", {
          expression: `(() => ({
            overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
            h1Count: document.querySelectorAll("h1").length,
            hasSidebar: !!document.querySelector(".t-sidebar"),
            bodyLen: document.body.innerText.trim().length,
          }))()`,
          returnByValue: true,
        });
        v = result.value;
        if (v.h1Count >= 1 && v.bodyLen > 100) break;
        await new Promise((r) => setTimeout(r, 100));
      }
      const ok = v.overflowPx === 0 && v.h1Count === 1 && !v.hasSidebar && cdp.consoleErrors.length === 0 && v.bodyLen > 100;
      if (!ok) failures += 1;
      results.push({ route, width: vp.w, ...v, consoleErrors: cdp.consoleErrors.length, status: ok ? "PASS" : "FAIL" });
    }
  }

  // Interactive smoke checks at 1440px
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send("Page.navigate", { url: `${BASE_URL}/markets` });
  await new Promise((r) => setTimeout(r, 900));
  await cdp.send("Runtime.evaluate", {
    expression: `Array.from(document.querySelectorAll(".t-top-links button")).find((b) => b.textContent?.includes("Markets"))?.click()`,
  });
  await new Promise((r) => setTimeout(r, 200));
  const { result: megaCheck } = await cdp.send("Runtime.evaluate", {
    expression: `!!document.querySelector(".t-mega-menu")`,
    returnByValue: true,
  });
  await cdp.send("Runtime.evaluate", {
    expression: `Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.includes("Watchlist"))?.click()`,
  });
  await new Promise((r) => setTimeout(r, 200));
  const { result: wlCheck } = await cdp.send("Runtime.evaluate", {
    expression: `!!document.querySelector(".wl-drawer-body, [role='dialog']")`,
    returnByValue: true,
  });
  const navCheck = { value: { mega: Boolean(megaCheck.value), wl: Boolean(wlCheck.value) } };
  if (!navCheck.value.mega || !navCheck.value.wl) failures += 1;

  const lines = [
    "# Caveat Emptor — Phase P8 Automated QA Report",
    "",
    `Generated: ${new Date().toISOString()}`,
    `Total route checks: ${results.length} (${VIEWPORTS.map((v) => `${v.w}px`).join(", ")})`,
    `Interactive nav check: Markets mega menu = ${navCheck.value.mega ? "PASS" : "FAIL"}, Watchlist drawer = ${navCheck.value.wl ? "PASS" : "FAIL"}`,
    `Overall result: **${failures === 0 ? "PASS (0 failures)" : `FAIL (${failures} failures)`}**`,
    "",
    "| Route | Width | Overflow (px) | H1 Count | Sidebar | Console Errors | Status |",
    "| :--- | ---: | ---: | ---: | :---: | ---: | :---: |",
    ...results.map((r) => `| \`${r.route}\` | ${r.width} | ${r.overflowPx} | ${r.h1Count} | ${r.hasSidebar} | ${r.consoleErrors} | ${r.status} |`),
    "",
  ];
  fs.writeFileSync(REPORT_PATH, lines.join("\n"));
  console.log(`QA Report written to ${REPORT_PATH} — ${failures} failures`);
  cdp.close();
  if (failures > 0) process.exit(1);
} finally {
  chrome.kill("SIGKILL");
  preview.kill("SIGKILL");
}
