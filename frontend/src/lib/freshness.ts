import type { EodMeta, FeedState, Quote, WireTick } from "../types/market";

const EOD_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatEodBadge(meta?: EodMeta | null): string {
  if (!meta?.asOf) return "End of day";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(meta.asOf);
  if (!m) return `End of day · ${meta.asOf}${meta.asOfTimeIst ? `, ${meta.asOfTimeIst}` : ""}`;
  const day = Number(m[3]);
  const mon = EOD_MONTHS[Number(m[2]) - 1] ?? m[2];
  return `End of day · ${day} ${mon} ${m[1]}${meta.asOfTimeIst ? `, ${meta.asOfTimeIst}` : ""}`;
}

export const fromWire = (w: WireTick): Quote => ({
  key: w.s,
  ltp: w.ltp,
  prevClose: w.pc,
  change: w.ch,
  changePct: w.chp,
  open: w.o,
  high: w.h,
  low: w.l,
  volume: w.v,
  ts: w.t,
  y52h: w.y52h,
  y52l: w.y52l,
  c30: w.c30,
  source: w.src,
  exchange: w.ex,
  timestampEstimated: w.te ?? false,
  dailyClose: w.dc ?? false,
  freshnessStatus: w.freshness_status,
  exchangeTimestamp: w.exchange_timestamp,
  receivedAt: w.received_at,
  quoteAgeMs: w.quote_age_ms,
});

export const PROVIDER_RANK: Record<string, number> = {
  fyers: 5,
  upstox: 4,
  nse: 3,
  yahoo: 2,
  nse_eod: 1,
  static_eod: 1,
};

export function providerRank(source?: string): number {
  return PROVIDER_RANK[String(source || "").trim().toLowerCase()] ?? 0;
}

/**
 * CE-001: Single pure quote-acceptance reducer shared across edge fallback,
 * WebSocket buffer, lookup ingestion, and batch flusher.
 * Guarantees accepted quotes never regress on late/stale/estimated arrivals.
 */
export function shouldAcceptQuote(cur: Quote | undefined, incoming: Quote): boolean {
  if (!incoming || !Number.isFinite(incoming.ltp) || incoming.ltp <= 0) return false;
  if (!cur) return true;

  const curEst = Boolean(cur.timestampEstimated);
  const inEst = Boolean(incoming.timestampEstimated);
  // Never let an estimated-timestamp quote replace a verified exchange-timestamp quote
  if (inEst && !curEst && (cur.exchangeTimestamp ?? cur.ts) > 0) return false;

  const curTs = Number(cur.exchangeTimestamp ?? cur.ts ?? 0);
  const inTs = Number(incoming.exchangeTimestamp ?? incoming.ts ?? 0);
  const curRank = providerRank(cur.source);
  const inRank = providerRank(incoming.source);

  if (inTs > 0 && curTs > 0) {
    if (inTs < curTs) return false;
    if (inTs === curTs && inRank < curRank) return false;
  } else if (inTs === 0 && curTs > 0 && inRank <= curRank) {
    return false;
  }

  return true;
}

export const quoteSourceName = (source?: string, exchange?: string): string => {
  if (source === "fyers") return "Fyers";
  if (source === "upstox") return "Upstox";
  if (source === "nse") return "NSE";
  if (source === "nse_eod") return "NSE EOD";
  if (source === "yahoo") return `Yahoo${exchange ? ` · ${exchange}` : ""}`;
  return "Source unknown";
};

export type QuoteFreshnessKind = "live" | "delayed" | "cached" | "stale" | "unavailable";

export interface QuoteFreshness {
  kind: QuoteFreshnessKind;
  badge: string;
  cssClass: string;
  title: string;
}

export function classifyQuoteFreshness(
  quote: Quote | undefined,
  feed: FeedState,
  nowMs: number,
  unavailable = false
): QuoteFreshness {
  if (!quote) {
    return {
      kind: "unavailable",
      badge: unavailable ? "Unavailable" : "Waiting",
      cssClass: "fresh-unavailable",
      title: unavailable ? "No provider returned a quote for this symbol." : "Waiting for the backend to deliver a quote.",
    };
  }
  if (quote.source === "nse_eod") {
    return {
      kind: "cached",
      badge: formatEodBadge(feed.eodMeta),
      cssClass: "fresh-cached",
      title: "Official NSE end-of-day closing data.",
    };
  }
  if (!feed.marketOpen || quote.dailyClose || quote.freshnessStatus === "MARKET_CLOSED") {
    return {
      kind: "cached",
      badge: quote.dailyClose ? "Last close" : "Last session",
      cssClass: "fresh-cached",
      title: quote.dailyClose
        ? "End-of-day close from historical candles (not an intraday quote)."
        : "Last available trading session quote; market is currently closed.",
    };
  }
  if (quote.freshnessStatus === "UNKNOWN" || quote.timestampEstimated) {
    return {
      kind: "stale",
      badge: "Unverified",
      cssClass: "fresh-stale",
      title: "Exchange timestamp unavailable; quote cannot be verified as live.",
    };
  }
  const effectiveTs = quote.exchangeTimestamp ?? quote.ts;
  // CE-042: Always compute elapsed age live from exchange timestamp and current clock
  // so quiet or disconnected symbols cross the stale threshold instead of freezing.
  const ageSec =
    effectiveTs > 0
      ? Math.max(0, Math.round(nowMs / 1000 - effectiveTs))
      : quote.quoteAgeMs != null
        ? Math.max(0, Math.round(quote.quoteAgeMs / 1000))
        : 0;
  const isRealTime = quote.source === "fyers" || quote.source === "upstox";
  const staleLimit = quote.source === "yahoo" ? 1200 : Math.max(90, (feed.pollIntervalSeconds || 6) * 8);
  const refreshFailing = feed.pollFailing && !isRealTime;
  if (quote.freshnessStatus === "STALE" || refreshFailing || (feed.stale && !isRealTime) || ageSec > staleLimit) {
    return {
      kind: "stale",
      badge: "Stale",
      cssClass: "fresh-stale",
      title: refreshFailing
        ? `Refresh failed (${feed.lastPollError || "provider error"}). Retaining last valid quote.`
        : `Quote timestamp is ${Math.floor(ageSec / 60)}m ${ageSec % 60}s old during market hours. Verify before acting.`,
    };
  }
  if (quote.source === "yahoo") {
    return {
      kind: "delayed",
      badge: "Delayed",
      cssClass: "fresh-delayed",
      title: "Yahoo Finance quotes are provider-delayed (~15 min) and not real-time.",
    };
  }
  return {
    kind: "live",
    badge: isRealTime ? "Live" : "Near RT",
    cssClass: "fresh-live",
    title:
      quote.source === "fyers"
        ? "Live Fyers WebSocket quote."
        : quote.source === "upstox"
          ? "Live Upstox market quote."
          : "Near real-time polled NSE quote.",
  };
}
