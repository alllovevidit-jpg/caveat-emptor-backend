import { memo, useMemo, useState } from "react";
import { NL_PRESETS, parseNlQuery, type NlFilterChip } from "../lib/nlScreener";

export const NaturalScreenerBar = memo(function NaturalScreenerBar({
  value,
  onChange,
  disabledIds,
  onToggleChip,
  matchCount,
  totalCount,
}: {
  value: string;
  onChange: (next: string) => void;
  disabledIds: Set<string>;
  onToggleChip: (chipId: string) => void;
  matchCount: number;
  totalCount: number;
}) {
  const [focused, setFocused] = useState(false);

  const parsedChips = useMemo<NlFilterChip[]>(() => parseNlQuery(value), [value]);
  const activeCount = parsedChips.filter((c) => !disabledIds.has(c.id)).length;

  return (
    <div className={`ce-nl-wrap${focused ? " ce-nl-focused" : ""}`} role="search" aria-label="Plain-English NIFTY 500 scanner">
      <div className="ce-nl-row">
        <span className="ce-nl-icon" aria-hidden="true">⌕</span>
        <input
          type="text"
          className="ce-nl-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder='Try: "near 52w high above sma 50" or "it rsi 45-65 vol > 1.5x"'
          aria-label="Plain-English stock filter"
        />
        {value.trim() && (
          <button
            type="button"
            className="ce-nl-clear"
            onClick={() => onChange("")}
            aria-label="Clear plain-English scan"
          >
            Clear
          </button>
        )}
        <span className="ce-nl-count num" aria-live="polite">
          {matchCount}/{totalCount}
        </span>
      </div>

      <div className="ce-nl-presets" aria-label="Quick scan presets">
        {NL_PRESETS.map((p) => {
          const isOn = value.trim().toLowerCase() === p.query.toLowerCase();
          return (
            <button
              key={p.id}
              type="button"
              className={`ce-preset-chip${isOn ? " ce-preset-on" : ""}`}
              onClick={() => onChange(isOn ? "" : p.query)}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {parsedChips.length > 0 && (
        <div className="ce-nl-chips" aria-label="Parsed active filters">
          <span className="muted small">
            {activeCount > 0 ? "Active filters:" : "All parsed filters muted:"}
          </span>
          {parsedChips.map((c) => {
            const muted = disabledIds.has(c.id);
            return (
              <button
                key={c.id}
                type="button"
                className={`ce-nl-chip${muted ? " ce-nl-chip-off" : ""}`}
                onClick={() => onToggleChip(c.id)}
                title={muted ? "Click to re-enable filter" : "Click to mute this filter"}
              >
                <span>{c.label}</span>
                <span aria-hidden="true">{muted ? "+" : "×"}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});
