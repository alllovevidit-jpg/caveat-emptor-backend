#!/usr/bin/env node
/**
 * Zero-dependency lightweight concurrency benchmark (Audit CE-032 $0 alternative).
 * Usage:
 *   node scripts/load-test-lite.mjs https://caveat-emptor-nse.vercel.app/desk 50 10
 */
const target = process.argv[2] || "https://caveat-emptor-nse.vercel.app/";
const total = Math.max(1, Number(process.argv[3] || 30));
const concurrency = Math.max(1, Math.min(total, Number(process.argv[4] || 10)));

const latencies = [];
const statuses = {};
let failed = 0;
let cursor = 0;

function pct(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

async function worker() {
  while (true) {
    const i = cursor++;
    if (i >= total) return;
    const t0 = performance.now();
    try {
      const res = await fetch(target, { signal: AbortSignal.timeout(15000) });
      const ms = performance.now() - t0;
      latencies.push(ms);
      statuses[res.status] = (statuses[res.status] || 0) + 1;
      await res.arrayBuffer();
      if (!res.ok) failed++;
    } catch {
      failed++;
      statuses.ERR = (statuses.ERR || 0) + 1;
    }
  }
}

const start = performance.now();
await Promise.all(Array.from({ length: concurrency }, worker));
const wallMs = performance.now() - start;
latencies.sort((a, b) => a - b);

console.log(JSON.stringify({
  target,
  total,
  concurrency,
  failed,
  wall_ms: Math.round(wallMs),
  rps: Number(((total / wallMs) * 1000).toFixed(2)),
  p50_ms: Math.round(pct(latencies, 50)),
  p95_ms: Math.round(pct(latencies, 95)),
  p99_ms: Math.round(pct(latencies, 99)),
  statuses,
}, null, 2));
if (failed > 0) process.exitCode = 1;
