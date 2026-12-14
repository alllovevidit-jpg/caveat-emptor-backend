import { tickerOf } from "../lib/format";
import type { Row } from "../types/market";

export function AlertBanner({
  flagged,
  held,
  onShow,
  onOpen,
}: {
  flagged: Row[];
  held: Row[];
  onShow: () => void;
  onOpen: (symbol: string) => void;
}) {
  if (flagged.length === 0) return null;
  const lead = held.length > 0 ? held : flagged.slice(0, 3);
  return (
    <div className={`alert ${held.length > 0 ? "alert-held" : ""}`} role="alert">
      <span className="alert-badge-icon" aria-hidden="true">
        !
      </span>
      <div className="alert-text">
        <b>{held.length > 0 ? "Held positions with downtrend readings: " : "Downtrend readings: "}</b>
        {held.length > 0
          ? `${held.length} of your holdings show a sell or book-profit signal.`
          : `${flagged.length} stocks show a sell or book-profit signal.`}{" "}
        {lead.map((r, i) => (
          <span key={r.stock.symbol}>
            <button className="alert-link" onClick={() => onOpen(r.stock.symbol)}>
              {tickerOf(r.stock.symbol)}
            </button>
            {i < lead.length - 1 ? ", " : ""}
          </span>
        ))}
      </div>
      <button className="alert-btn" onClick={onShow}>
        Show all {flagged.length}
      </button>
    </div>
  );
}

export function LookupDock({
  value,
  busy,
  message,
  onChange,
  onSubmit,
}: {
  value: string;
  busy: boolean;
  message: { tone: "ok" | "bad"; text: string } | null;
  onChange: (v: string) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="dock">
      <form
        className="dock-inner"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <div className="dock-copy">
          <span className="dock-title">On-demand quote</span>
          <span className="muted small">Request a quote for any NSE symbol outside the NIFTY 500 list</span>
        </div>
        <input
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          placeholder="NSE symbol (e.g. ZENSARTECH)"
          aria-label="NSE symbol to fetch"
          spellCheck={false}
          autoCapitalize="characters"
        />
        <button className="btn btn-accent" type="submit" disabled={busy || value.trim() === ""}>
          {busy ? "Fetching…" : "Fetch quote"}
        </button>
        {message && (
          <span className={`dock-msg ${message.tone === "ok" ? "txt-up" : "txt-error"}`} role="status">
            {message.tone === "bad" && <span aria-hidden="true">⚠ </span>}
            {message.text}
          </span>
        )}
      </form>
    </div>
  );
}
