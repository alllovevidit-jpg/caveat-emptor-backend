import assert from "node:assert/strict";
import {
  FEATURE_GMP,
  formatRelativeBiddingChip,
  minInvestment,
  OfficialLinksIpoProvider,
  SampleIpoProvider,
} from "../src/lib/ipoProvider.ts";

// 1. GMP feature flag is off by default
assert.equal(FEATURE_GMP, false);

// 2. Relative bidding chips
assert.equal(formatRelativeBiddingChip("2026-12-14", "2026-12-16", "2026-12-14", "current"), "Opens today");
assert.equal(formatRelativeBiddingChip("2026-12-13", "2026-12-15", "2026-12-14", "current"), "Closes tomorrow");
assert.equal(formatRelativeBiddingChip("2026-12-12", "2026-12-14", "2026-12-14", "current"), "Closes today");
assert.equal(formatRelativeBiddingChip("2026-12-15", "2026-12-17", "2026-12-14", "upcoming"), "Opens tomorrow");
assert.equal(formatRelativeBiddingChip("2026-12-18", "2026-12-20", "2026-12-14", "upcoming"), "Opens in 4 days");
assert.equal(formatRelativeBiddingChip(null, null, "2026-12-14", "expected"), "Dates TBA");
assert.equal(formatRelativeBiddingChip("2026-12-01", "2026-12-03", "2026-12-14", "listed"), "Listed");

// 3. Providers
const official = await new OfficialLinksIpoProvider().load();
assert.equal(official.isSample, false);
assert.equal(official.items.length, 0);
assert.ok(official.officialLinks.length >= 4);

const sample = await new SampleIpoProvider().load();
assert.equal(sample.isSample, true);
assert.equal(sample.items.length, 4);
assert.equal(minInvestment(sample.items[0]), 442 * 33);
assert.equal(minInvestment(sample.items[2]), null);

console.log("ipo unit tests passed: all assertions ok");
