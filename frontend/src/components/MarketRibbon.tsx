import { INDICES } from "../data/universe";
import { ago, dirClass, dirOf, fmtDirPct, fmtINR, istTimestamp } from "../lib/format";
import { classifyQuoteFreshness, quoteSourceName } from "../lib/freshness";
import type { ConnStatus, FeedState, Quote } from "../types/market";

export function FeedPill({ status, waking, feed, now }: { status: ConnStatus; waking: boolean; feed: FeedState; now: number }) {
  let tone: "ok" | "warn" | "bad" = "ok";
  let text = feed.label;
  if (status !== "live") {
    tone = status === "connecting" || waking ? "warn" : "bad";
    text = waking ? "Waking backend…" : status === "connecting" ? "Connecting to backend" : "Backend offline";
  } else if (feed.source === "none" && feed.freshness === "unavailable") {
    tone = "bad";
    text = "No data source";
  } else if (feed.freshness === "stale" || (feed.marketOpen && (feed.stale || feed.pollFailing))) {
    tone = "bad";
    text = "Stale · Refresh failing";
  } else if (!feed.marketOpen) {
    tone = "warn";
    if (feed.session?.phase === "HOLIDAY" && feed.session.holidayName) {
      text = `NSE holiday (${feed.session.holidayName}) · Last session`;
    } else if (feed.session?.phase === "WEEKEND") {
      text = "Weekend · Last session";
    } else if (feed.session?.phase === "PRE_OPEN") {
      text = "Pre-open · Last session";
    } else {
      text = "Market closed · Last session";
    }
  } else if (feed.delayed || feed.freshness === "delayed") {
    tone = "warn";
    text = feed.label || "Yahoo · Delayed";
  }
  const quoteTs = feed.lastQuoteAt || feed.updatedAt;
  return (
    <div className={`feed feed-${tone}`} title={feed.detail || text} role="status" aria-live="polite">
      <span className="feed-dot" />
      <span className="feed-text">{text}</span>
      {status === "live" && quoteTs > 0 && (
        <span className="feed-age">
          {feed.marketOpen ? `quote ${ago(now, quoteTs)}` : `as of ${istTimestamp(quoteTs)} IST`}
        </span>
      )}
    </div>
  );
}

export function MarketRibbon({
  quotes,
  status,
  waking,
  feed,
  now,
}: {
  quotes: Record<string, Quote>;
  status: ConnStatus;
  waking: boolean;
  feed: FeedState;
  now: number;
}) {
  return (
    <div className="ribbon" role="region" aria-label="Indian benchmark indices">
      <div className="ribbon-inner">
        <div className="ribbon-scroll">
          {INDICES.map(({ key, label }) => {
            const q = quotes[key];
            const d = dirOf(q?.changePct ?? 0);
            const freshness = classifyQuoteFreshness(q, feed, now);
            return (
              <div
                className="ribbon-item"
                key={key}
                title={
                  q
                    ? `${label}: ${quoteSourceName(q.source, q.exchange)} · ${freshness.badge} · ${istTimestamp(q.ts)} IST (${freshness.title})`
                    : `${label}: Waiting for quote`
                }
              >
                <span className="ribbon-label">{label}</span>
                {q ? (
                  <>
                    <span className="ribbon-value">{fmtINR(q.ltp)}</span>
                    <span className={`ribbon-delta ${dirClass(d)}`}>
                      {fmtDirPct(q.changePct)}
                    </span>
                    {freshness.kind === "stale" && <span className="ribbon-fresh fresh-stale">Stale</span>}
                    {freshness.kind === "delayed" && <span className="ribbon-fresh fresh-delayed">Delayed</span>}
                  </>
                ) : (
                  <span className="muted small" style={{ opacity: 0.65 }}>—</span>
                )}
              </div>
            );
          })}
        </div>
        <FeedPill status={status} waking={waking} feed={feed} now={now} />
      </div>
    </div>
  );
}
