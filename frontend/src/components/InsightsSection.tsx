import { ago, dirClass, dirOf, fmtCrore, fmtCurrency, fmtDirPct, istTimestamp, tickerOf } from "../lib/format";
import type { ConnStatus, FeedState, Row } from "../types/market";

export function MoverList({
  title,
  rows,
  empty,
  onPick,
}: {
  title: string;
  rows: Row[];
  empty: string;
  onPick: (symbol: string) => void;
}) {
  return (
    <section className="panel reveal">
      <h2 className="panel-title">{title}</h2>
      {rows.length === 0 && <div className="muted small">{empty}</div>}
      <ul className="movers">
        {rows.map((r) => (
          <li key={r.stock.symbol}>
            <button className="mover" onClick={() => onPick(r.stock.symbol)}>
              <span className="mover-id">
                <span className="mover-sym">{tickerOf(r.stock.symbol)}</span>
                <span className="mover-name">{r.stock.name}</span>
              </span>
              <span className="mover-right">
                <span className="mover-price">{r.quote ? fmtCurrency(r.price) : "—"}</span>
                {r.quote && <span className={dirClass(dirOf(r.pct))}>{fmtDirPct(r.pct)}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SectorBars({
  items,
  activeGroup,
  onPick,
}: {
  items: { name: string; avg: number | null; count: number }[];
  activeGroup?: string;
  onPick: (name: string) => void;
}) {
  const sortedItems = [...items].sort((a, b) => {
    const aOther = a.name.toLowerCase() === "other";
    const bOther = b.name.toLowerCase() === "other";
    if (aOther !== bOther) return aOther ? 1 : -1;
    return 0;
  });
  const max = Math.max(1, ...sortedItems.map((i) => Math.abs(i.avg ?? 0)));
  return (
    <section className="panel reveal">
      <h2 className="panel-title">Sector performance</h2>
      <ul className="sbars">
        {sortedItems.map((i) => {
          const d = i.avg === null ? "flat" : dirOf(i.avg);
          return (
            <li key={i.name}>
              <button
                className={`sbar ${activeGroup === i.name ? "sbar-active" : ""}`}
                onClick={() => onPick(i.name)}
                aria-label={`${i.name}: ${i.avg === null ? "no data" : fmtDirPct(i.avg)}, ${i.count} constituents`}
                title={`${i.name} (${i.count} constituents) — click to filter`}
              >
                <span className="sbar-name">{i.name}</span>
                <span className="sbar-track">
                  <span className="sbar-mid" />
                  {i.avg !== null && (
                    <span
                      className={`sbar-fill sbar-${d}`}
                      style={
                        i.avg >= 0
                          ? { left: "50%", width: `${(i.avg / max) * 50}%` }
                          : { right: "50%", width: `${(-i.avg / max) * 50}%` }
                      }
                    />
                  )}
                </span>
                <span className={`sbar-val ${i.avg === null ? "" : dirClass(d)}`}>
                  {i.avg === null ? "—" : fmtDirPct(i.avg)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function ActiveList({ rows, onPick }: { rows: Row[]; onPick: (symbol: string) => void }) {
  return (
    <section className="panel reveal">
      <h2 className="panel-title">Most traded today</h2>
      {rows.length === 0 && <div className="muted small">Waiting for volume data.</div>}
      <ul className="movers">
        {rows.map((r) => (
          <li key={r.stock.symbol}>
            <button className="mover" onClick={() => onPick(r.stock.symbol)}>
              <span className="mover-id">
                <span className="mover-sym">{tickerOf(r.stock.symbol)}</span>
                <span className="mover-name">{r.stock.name}</span>
              </span>
              <span className="mover-right">
                <span className="mover-price">{fmtCrore(r.price * (r.quote?.volume ?? 0))}</span>
                <span className={dirClass(dirOf(r.pct))}>{fmtDirPct(r.pct)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DataHealthPanel({
  feed,
  nowMs,
  status,
  priced,
  total,
  withHistory,
  missing,
  stale,
}: {
  feed: FeedState;
  nowMs: number;
  status: ConnStatus;
  priced: number;
  total: number;
  withHistory: number;
  missing: string[];
  stale: boolean;
}) {
  const quoteTs = feed.lastQuoteAt || feed.updatedAt;
  const age = quoteTs > 0 ? Math.max(0, Math.round(nowMs / 1000 - quoteTs)) : null;
  const pollAge = feed.lastPollSuccessAt > 0 ? Math.max(0, Math.round(nowMs / 1000 - feed.lastPollSuccessAt)) : null;
  const historyAge =
    feed.analyticsUpdatedAt > 0 ? Math.max(0, Math.round(nowMs / 1000 - feed.analyticsUpdatedAt)) : null;
  const universeAge =
    feed.universeUpdatedAt > 0 ? Math.max(0, Math.round(nowMs / 1000 - feed.universeUpdatedAt)) : null;
  const pollCadence = feed.pollIntervalSeconds || (feed.marketOpen ? 6 : 300);
  const historyCadence = feed.analyticsRefreshSeconds || 3 * 60 * 60;
  const cadenceLabel = (seconds: number): string =>
    seconds >= 3600 ? `~${Math.round(seconds / 3600)}h` : seconds >= 60 ? `~${Math.round(seconds / 60)}m` : `~${Math.round(seconds)}s`;
  const tone = status !== "live" || feed.freshness === "unavailable" || stale ? "bad" : feed.delayed || !feed.marketOpen ? "warn" : "ok";
  const marketLabel = feed.session
    ? feed.session.isOpen
      ? feed.session.specialSession
        ? `Open (${feed.session.specialSession})`
        : "Open (NSE cash)"
      : feed.session.holidayName
        ? `Closed (${feed.session.holidayName})`
        : feed.session.phase === "WEEKEND"
          ? "Closed (Weekend)"
          : feed.session.phase === "PRE_OPEN"
            ? "Pre-open"
            : "Closed"
    : feed.marketOpen
      ? "Open"
      : "Closed";

  return (
    <section className="panel reveal" id="data-methodology">
      <h2 className="panel-title">Data &amp; methodology</h2>
      <ul className="health">
        <li>
          <span>Backend</span>
          <b className={`hl-${status === "live" ? "ok" : "bad"}`}>{status === "live" ? "Connected" : status === "connecting" ? "Connecting" : "Offline"}</b>
        </li>
        <li>
          <span>Pipeline freshness</span>
          <b className={`hl-${tone}`}>{feed.freshness.toUpperCase()}</b>
        </li>
        <li>
          <span>Price source</span>
          <b className={`hl-${tone}`}>{feed.label || "None"}</b>
        </li>
        <li>
          <span>Quote collection</span>
          <b>{feed.source === "fyers" ? `Fyers stream + ${cadenceLabel(pollCadence)} polling` : `${cadenceLabel(pollCadence)} polling`}</b>
        </li>
        <li>
          <span>Latest quote time</span>
          <b className={`hl-${stale ? "bad" : "ok"}`}>
            {quoteTs > 0 ? `${istTimestamp(quoteTs)} IST (${age !== null && age < 60 ? `${age}s` : ago(nowMs, quoteTs)})` : "none yet"}
          </b>
        </li>
        {pollAge !== null && (
          <li>
            <span>Last successful poll</span>
            <b className={feed.pollFailing ? "hl-warn" : "hl-ok"}>{pollAge < 5 ? "just now" : `${pollAge}s ago`}</b>
          </li>
        )}
        <li>
          <span>Stocks priced</span>
          <b>
            {priced} of {total}
          </b>
        </li>
        <li>
          <span>Constituent list</span>
          <b>
            {feed.universeCount || total} · {feed.universeSource || "loading"}
          </b>
        </li>
        {universeAge !== null && (
          <li>
            <span>List last checked</span>
            <b>{universeAge < 60 ? "just now" : `${Math.floor(universeAge / 60)}m ago`}</b>
          </li>
        )}
        <li>
          <span>Daily technical history</span>
          <b className={withHistory < total * 0.8 ? "hl-warn" : "hl-ok"}>
            {withHistory} of {total} · {cadenceLabel(historyCadence)}
          </b>
        </li>
        <li>
          <span>History last refreshed</span>
          <b>{historyAge === null ? "loading" : historyAge < 60 ? "just now" : `${Math.floor(historyAge / 60)}m ago`}</b>
        </li>
        <li>
          <span>Estimated quote timestamps</span>
          <b className={feed.estimatedTimestampCount > 0 ? "hl-warn" : "hl-ok"}>{feed.estimatedTimestampCount}</b>
        </li>
        <li>
          <span>Market session</span>
          <b>{marketLabel}</b>
        </li>
      </ul>
      {feed.lastPollError && feed.pollFailing && (
        <p className="health-warning">
          <span className="status-icon" aria-hidden="true">⚠</span>
          <span>
            Warning: Refresh failing ({feed.lastPollError}). Existing prices are retained and marked stale until fresh quotes arrive.
          </span>
        </p>
      )}
      {feed.detail && <p className="health-note">{feed.detail}</p>}
      {missing.length > 0 && (
        <p className="muted small">
          No source returned a quote for: {missing.slice(0, 8).map((k) => tickerOf(k)).join(", ")}
          {missing.length > 8 ? ` and ${missing.length - 8} more` : ""}. These constituents remain listed as unavailable.
        </p>
      )}
      {feed.delayed && (
        <p className="health-warning">
          <span className="status-icon" aria-hidden="true">⚠</span>
          <span>
            Warning: Yahoo prices are provider-delayed. Polling more frequently cannot remove that delay; use a configured broker feed for streaming prices.
          </span>
        </p>
      )}
      {feed.estimatedTimestampCount > 0 && (
        <p className="health-warning">
          <span className="status-icon" aria-hidden="true">⚠</span>
          <span>
            Warning: For {feed.estimatedTimestampCount} quotes, the provider omitted a valid timestamp; the UI marks receipt time instead.
          </span>
        </p>
      )}
      <p className="health-note">
        Momentum scores use price history and current quotes, not company fundamentals. Headlines are cached separately.
      </p>
    </section>
  );
}
