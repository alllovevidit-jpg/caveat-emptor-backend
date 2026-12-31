import { describe, expect, it } from "vitest";
import { classifyQuoteFreshness, shouldAcceptQuote } from "./freshness";
import { computeSignal } from "./quant";
import type { FeedState, Quote } from "../types/market";

const baseQuote = (overrides: Partial<Quote> = {}): Quote => ({
  key: "RELIANCE.NS",
  ltp: 1250,
  prevClose: 1240,
  change: 10,
  changePct: 0.81,
  open: 1242,
  high: 1260,
  low: 1235,
  volume: 100000,
  ts: 1_700_000_000,
  exchangeTimestamp: 1_700_000_000,
  quoteAgeMs: 2_000,
  source: "upstox",
  freshnessStatus: "LIVE",
  timestampEstimated: false,
  ...overrides,
});

const openFeed = {
  source: "upstox",
  label: "Upstox, live",
  detail: "",
  note: "",
  delayed: false,
  stale: false,
  pollFailing: false,
  lastPollError: "",
  pollIntervalSeconds: 2,
  marketOpen: true,
  freshness: "live",
  updatedAt: 1_700_000_000,
  lastQuoteAt: 1_700_000_000,
  receivedAt: 1_700_000_000_000,
} as FeedState;

describe("CE-042 live elapsed quote age", () => {
  it("advances quote age from exchangeTimestamp instead of freezing at supplied quoteAgeMs", () => {
    const q = baseQuote({ quoteAgeMs: 2_000, exchangeTimestamp: 1_700_000_000 });
    // 120 seconds later with zero new packets — staleLimit is max(90, 2*8) = 90s
    const laterMs = (1_700_000_000 + 120) * 1000;
    const res = classifyQuoteFreshness(q, openFeed, laterMs);
    expect(res.kind).toBe("stale");
    expect(res.badge).toBe("Stale");
  });
});

describe("CE-001 canonical quote reducer", () => {
  it("rejects older timestamps and lower-ranked ties", () => {
    const cur = baseQuote({ ts: 120, exchangeTimestamp: 120, source: "upstox" });
    expect(shouldAcceptQuote(cur, baseQuote({ ts: 110, exchangeTimestamp: 110, ltp: 999 }))).toBe(false);
    expect(shouldAcceptQuote(cur, baseQuote({ ts: 120, exchangeTimestamp: 120, source: "yahoo" }))).toBe(false);
    expect(shouldAcceptQuote(cur, baseQuote({ ts: 120, exchangeTimestamp: 120, source: "fyers" }))).toBe(true);
  });

  it("never lets estimated timestamps overwrite verified exchange timestamps", () => {
    const verified = baseQuote({ ts: 120, exchangeTimestamp: 120, timestampEstimated: false });
    const estimated = baseQuote({ ts: 999, exchangeTimestamp: undefined, timestampEstimated: true });
    expect(shouldAcceptQuote(verified, estimated)).toBe(false);
  });
});

describe("CE-027 computeSignal freshness gate", () => {
  it("returns null for unverified/estimated quotes unless allowUnverified is set", () => {
    const unverified = baseQuote({ freshnessStatus: "UNKNOWN", timestampEstimated: true });
    expect(computeSignal(unverified, undefined)).toBeNull();
    expect(computeSignal(unverified, undefined, { allowUnverified: true })).not.toBeNull();
  });
});
