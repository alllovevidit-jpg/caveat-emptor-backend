import { memo, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Analytics, FeedState, Row } from "../types/market";
import { dirClass, dirOf, fmtCompact, fmtCurrency, fmtDirPct, fmtNum, istTimestamp, tickerOf } from "../lib/format";
import { formatEodBadge } from "../lib/freshness";
import {
  computeRotationRows,
  computeScreenerEntries,
  computeSectorAverages,
  type ScreenerBoard,
  type ScreenerEntry,
} from "../lib/screenerBoards";
import { applyNlFilters, parseNlQuery } from "../lib/nlScreener";
import { NaturalScreenerBar } from "./NaturalScreenerBar";

const LS_SAVED_SCREENS = "signaldesk.savedScreens.v1";

export interface SavedScreen {
  id: string;
  name: string;
  board: ScreenerBoard;
  group: string;
  rsiFilter: "all" | "oversold" | "neutral" | "overbought";
  trendFilter: "all" | "above_sma50" | "above_sma20";
  query: string;
}

function loadSavedScreens(): SavedScreen[] {
  try {
    const raw = window.localStorage.getItem(LS_SAVED_SCREENS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function persistSavedScreens(screens: SavedScreen[]): void {
  try {
    window.localStorage.setItem(LS_SAVED_SCREENS, JSON.stringify(screens.slice(0, 8)));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export interface ScreenerBoardsProps {
  board: ScreenerBoard;
  allRows: Row[];
  filteredRows: Row[];
  analytics: Record<string, Analytics>;
  feed: FeedState;
  selected: string | null;
  group: string;
  rsiFilter: "all" | "oversold" | "neutral" | "overbought";
  trendFilter: "all" | "above_sma50" | "above_sma20";
  query: string;
  onOpen: (symbol: string) => void;
  onApplyScreen: (screen: Omit<SavedScreen, "id" | "name">) => void;
  onPickRotationSector: (sectorName: string) => void;
  children?: React.ReactNode;
}

type BoardSortKey = "metric" | "pct" | "price" | "volRatio" | "volume" | "symbol";

const BOARD_TABS: Array<{ id: ScreenerBoard; label: string; path: string; desc: string }> = [
  { id: "all", label: "All Stocks", path: "/screener", desc: "Full NIFTY 500 table or card grid with technical filters" },
  { id: "momentum", label: "Momentum", path: "/screener/momentum", desc: "Risk-adjusted 0–100 composite (6M/30D return, 52W high, SMA trend, RSI/MACD, volume)" },
  { id: "volume", label: "Volume anomaly", path: "/screener/volume", desc: "Unusual session volume relative to 20-day average" },
  { id: "rs", label: "Relative strength", path: "/screener/rs", desc: "Outperformance or underperformance versus sector average" },
  { id: "rotation", label: "Rotation", path: "/screener/rotation", desc: "Sector breadth, average return, and RSI overview" },
];

export const ScreenerBoards = memo(function ScreenerBoards({
  board,
  allRows,
  filteredRows,
  analytics,
  feed,
  selected,
  group,
  rsiFilter,
  trendFilter,
  query,
  onOpen,
  onApplyScreen,
  onPickRotationSector,
  children,
}: ScreenerBoardsProps) {
  const navigate = useNavigate();
  const [showFormula, setShowFormula] = useState(false);
  const [savedScreens, setSavedScreens] = useState<SavedScreen[]>(() => loadSavedScreens());
  const [copiedLink, setCopiedLink] = useState(false);
  const [limit, setLimit] = useState(50);
  const [sortBy, setSortBy] = useState<BoardSortKey>("metric");
  const [sortAsc, setSortAsc] = useState(false);
  const [nlQuery, setNlQuery] = useState("");
  const [disabledChipIds, setDisabledChipIds] = useState<Set<string>>(() => new Set());

  const handleNlChange = (next: string) => {
    setNlQuery(next);
    setDisabledChipIds(new Set());
    setLimit(50);
  };

  const handleToggleNlChip = (chipId: string) => {
    setDisabledChipIds((prev) => {
      const next = new Set(prev);
      if (next.has(chipId)) next.delete(chipId);
      else next.add(chipId);
      return next;
    });
  };

  const activeNlChips = useMemo(
    () => parseNlQuery(nlQuery).filter((c) => !disabledChipIds.has(c.id)),
    [nlQuery, disabledChipIds],
  );

  const nlFilteredRows = useMemo(
    () => (activeNlChips.length > 0 ? applyNlFilters(filteredRows, analytics, activeNlChips) : filteredRows),
    [filteredRows, analytics, activeNlChips],
  );

  const sectorAvgs = useMemo(() => computeSectorAverages(allRows), [allRows]);

  const entries = useMemo(
    () => computeScreenerEntries(nlFilteredRows, analytics, sectorAvgs),
    [nlFilteredRows, analytics, sectorAvgs],
  );

  const rotationRows = useMemo(
    () => computeRotationRows(allRows, analytics),
    [allRows, analytics],
  );

  const sortedEntries = useMemo(() => {
    if (board === "all" || board === "rotation") return [];
    const copy = [...entries];
    const dir = sortAsc ? 1 : -1;
    copy.sort((a, b) => {
      if (sortBy === "symbol") {
        return a.row.stock.symbol.localeCompare(b.row.stock.symbol) * dir;
      }
      const val = (e: ScreenerEntry): number => {
        if (sortBy === "pct") return e.row.pct ?? -Infinity;
        if (sortBy === "price") return e.row.price ?? -Infinity;
        if (sortBy === "volRatio") return e.volRatio ?? -Infinity;
        if (sortBy === "volume") return e.row.quote?.volume ?? -Infinity;
        if (board === "momentum") return e.momentumScore ?? -Infinity;
        if (board === "volume") return e.volRatio ?? -Infinity;
        return e.rsScore ?? -Infinity;
      };
      const av = val(a);
      const bv = val(b);
      if (av === bv) return 0;
      return (av - bv) * dir;
    });
    return copy;
  }, [entries, board, sortBy, sortAsc]);

  const visibleEntries = useMemo(() => sortedEntries.slice(0, limit), [sortedEntries, limit]);
  const remaining = Math.max(0, sortedEntries.length - visibleEntries.length);

  const asOfText = useMemo(() => {
    if (feed.source === "eod" && feed.eodMeta) return formatEodBadge(feed.eodMeta);
    if (feed.lastQuoteAt) return `As of ${istTimestamp(feed.lastQuoteAt)}`;
    return "End-of-day snapshot";
  }, [feed.source, feed.eodMeta, feed.lastQuoteAt]);

  const toggleSort = (key: BoardSortKey) => {
    if (sortBy === key) {
      setSortAsc((a) => !a);
    } else {
      setSortBy(key);
      setSortAsc(key === "symbol");
    }
  };

  const handleSaveScreen = () => {
    const parts = [
      BOARD_TABS.find((t) => t.id === board)?.label ?? "All",
      group !== "All" ? group : null,
      rsiFilter !== "all" ? `RSI:${rsiFilter}` : null,
      trendFilter !== "all" ? trendFilter : null,
      query.trim() ? `"${query.trim()}"` : null,
    ].filter(Boolean);
    const name = parts.join(" · ");
    const next: SavedScreen = {
      id: `${Date.now()}`,
      name,
      board,
      group,
      rsiFilter,
      trendFilter,
      query,
    };
    const updated = [next, ...savedScreens.filter((s) => s.name !== name)].slice(0, 8);
    setSavedScreens(updated);
    persistSavedScreens(updated);
  };

  const handleRemoveScreen = (id: string) => {
    const updated = savedScreens.filter((s) => s.id !== id);
    setSavedScreens(updated);
    persistSavedScreens(updated);
  };

  const handleCopyShareUrl = async () => {
    const params = new URLSearchParams();
    if (group !== "All") params.set("sector", group);
    if (rsiFilter !== "all") params.set("rsi", rsiFilter);
    if (trendFilter !== "all") params.set("trend", trendFilter);
    if (query.trim()) params.set("q", query.trim());
    const base = board === "all" ? "/screener" : `/screener/${board}`;
    const qs = params.toString();
    const url = `${window.location.origin}${base}${qs ? `?${qs}` : ""}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      window.history.replaceState(null, "", `${base}${qs ? `?${qs}` : ""}`);
    }
  };

  const activeTabInfo = BOARD_TABS.find((t) => t.id === board) ?? BOARD_TABS[0];

  return (
    <div className="sc-wrap">
      {/* Board navigation + actions */}
      <div className="sc-board-bar">
        <div className="sc-board-tabs" role="tablist" aria-label="Screener boards">
          {BOARD_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={board === t.id}
              className={`sc-board-tab${board === t.id ? " sc-board-tab-on" : ""}`}
              onClick={() => {
                setLimit(50);
                setSortBy("metric");
                setSortAsc(false);
                navigate(t.path);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="sc-board-actions">
          <button
            type="button"
            className="btn btn-ghost"
            aria-expanded={showFormula}
            onClick={() => setShowFormula((v) => !v)}
          >
            How is this calculated?
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleSaveScreen}>
            Save screen
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleCopyShareUrl}>
            {copiedLink ? "Link copied" : "Share URL"}
          </button>
        </div>
      </div>

      <div className="sc-meta-strip">
        <span>
          <strong>{activeTabInfo.label}:</strong> {activeTabInfo.desc}
        </span>
        <span className="sc-asof">{asOfText}</span>
      </div>

      {board !== "rotation" && (
        <NaturalScreenerBar
          value={nlQuery}
          onChange={handleNlChange}
          disabledIds={disabledChipIds}
          onToggleChip={handleToggleNlChip}
          matchCount={nlFilteredRows.length}
          totalCount={filteredRows.length}
        />
      )}

      {savedScreens.length > 0 && (
        <div className="sc-saved-row" aria-label="Saved screens">
          <span className="sc-saved-label">Saved:</span>
          {savedScreens.map((s) => (
            <span key={s.id} className="sc-saved-chip">
              <button
                type="button"
                className="sc-saved-apply"
                onClick={() => {
                  setLimit(50);
                  onApplyScreen({
                    board: s.board,
                    group: s.group,
                    rsiFilter: s.rsiFilter,
                    trendFilter: s.trendFilter,
                    query: s.query,
                  });
                }}
              >
                {s.name}
              </button>
              <button
                type="button"
                className="sc-saved-del"
                aria-label={`Remove saved screen ${s.name}`}
                onClick={() => handleRemoveScreen(s.id)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {showFormula && (
        <div className="sc-formula-box" role="region" aria-label="Screener formulas">
          <div className="sc-formula-grid">
            <div>
              <strong>Momentum score (0–100)</strong>
              <p>
                Risk-adjusted composite: <code>35%</code> 6M/30D return ÷ volatility, <code>20%</code> 52W high
                proximity, <code>20%</code> SMA20/50 trend structure, <code>15%</code> RSI/MACD health, and{" "}
                <code>10%</code> volume-confirmed session impulse.
              </p>
            </div>
            <div>
              <strong>Volume anomaly</strong>
              <p>
                <code>Today Volume / 20d Avg Volume</code>. Values above <code>2.0×</code> indicate unusually active
                participation relative to the past 20 sessions.
              </p>
            </div>
            <div>
              <strong>Relative strength</strong>
              <p>
                <code>Stock Day % − Sector Avg Day %</code>. Positive values show outperformance versus peers in the
                same industry sector.
              </p>
            </div>
            <div>
              <strong>Sector rotation</strong>
              <p>
                Equal-weighted sector average return, advancer/decliner split, and average RSI(14) across all NIFTY 500
                constituents in each sector.
              </p>
            </div>
          </div>
          <p className="sc-caution">
            Educational screening only — scores reflect recent price and volume, not future returns or investment advice.
          </p>
        </div>
      )}

      {/* Board content */}
      {board === "all" ? (
        activeNlChips.length > 0 ? (
          <div className="sc-table-wrap">
            {nlFilteredRows.length === 0 ? (
              <div className="ce-empty-note">
                No stocks match all active filters. Try muting a chip or clearing the plain-English scan.
              </div>
            ) : (
              <table className="sc-table">
                <thead>
                  <tr>
                    <th>Stock</th>
                    <th>Sector</th>
                    <th className="num">Price</th>
                    <th className="num">Day %</th>
                    <th className="num">Momentum</th>
                    <th className="num">RSI(14)</th>
                    <th className="num">Vol vs 20d</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.slice(0, 80).map((e) => {
                    const sym = tickerOf(e.row.stock.symbol);
                    const d = dirOf(e.row.pct ?? 0);
                    return (
                      <tr key={e.row.stock.symbol} onClick={() => onOpen(e.row.stock.symbol)} style={{ cursor: "pointer" }}>
                        <td>
                          <strong>{sym}</strong>
                          <div className="muted small">{e.row.stock.name}</div>
                        </td>
                        <td className="muted small">{e.sectorName}</td>
                        <td className="num">{fmtCurrency(e.row.price)}</td>
                        <td className={`num ${dirClass(d)}`}>{fmtDirPct(e.row.pct)}</td>
                        <td className="num">{e.momentumScore != null ? `${e.momentumScore.toFixed(0)}/100` : "—"}</td>
                        <td className="num">{e.rsi != null ? fmtNum(e.rsi, 1) : "—"}</td>
                        <td className="num">{e.volRatio != null ? `${fmtNum(e.volRatio, 2)}×` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          children
        )
      ) : board === "rotation" ? (
        <div className="sc-table-wrap">
          <table className="sc-table">
            <thead>
              <tr>
                <th>Sector</th>
                <th className="num">Stocks</th>
                <th className="num">Avg %</th>
                <th className="num">Adv / Dec</th>
                <th className="num">Avg RSI</th>
                <th>Status</th>
                <th>Top mover</th>
                <th>Weakest</th>
              </tr>
            </thead>
            <tbody>
              {rotationRows.map((r) => (
                <tr key={r.sectorSlug}>
                  <td>
                    <button
                      type="button"
                      className="sc-sym-btn"
                      onClick={() => onPickRotationSector(r.sectorName)}
                    >
                      {r.sectorName}
                    </button>
                  </td>
                  <td className="num">{r.count}</td>
                  <td className={`num ${dirClass(dirOf(r.avgPct ?? NaN))}`}>
                    {r.avgPct != null ? fmtDirPct(r.avgPct) : "—"}
                  </td>
                  <td className="num">
                    <span className="pos">▲{r.up}</span> / <span className="neg">▼{r.down}</span>
                  </td>
                  <td className="num">{r.avgRsi != null ? fmtNum(r.avgRsi, 1) : "—"}</td>
                  <td>
                    <span
                      className={`sc-status-pill ${
                        r.status === "Advancing"
                          ? "sc-st-up"
                          : r.status === "Declining"
                            ? "sc-st-dn"
                            : "sc-st-mix"
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td>
                    {r.best ? (
                      <button
                        type="button"
                        className="sc-sym-btn"
                        onClick={() => onOpen(r.best!.stock.symbol)}
                      >
                        {tickerOf(r.best.stock.symbol)}{" "}
                        <span className="pos">{r.best.pct != null ? fmtDirPct(r.best.pct) : ""}</span>
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {r.worst ? (
                      <button
                        type="button"
                        className="sc-sym-btn"
                        onClick={() => onOpen(r.worst!.stock.symbol)}
                      >
                        {tickerOf(r.worst.stock.symbol)}{" "}
                        <span className="neg">{r.worst.pct != null ? fmtDirPct(r.worst.pct) : ""}</span>
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="sc-table-wrap sc-desktop-only">
            <table className="sc-table">
              <thead>
                <tr>
                  <th className="num">#</th>
                  <th>
                    <button type="button" className="sc-th-sort" onClick={() => toggleSort("symbol")}>
                      Stock {sortBy === "symbol" ? (sortAsc ? "↑" : "↓") : ""}
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" className="sc-th-sort" onClick={() => toggleSort("metric")}>
                      {board === "momentum" ? "Score" : board === "volume" ? "Vol Ratio" : "Rel Str"}{" "}
                      {sortBy === "metric" ? (sortAsc ? "↑" : "↓") : ""}
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" className="sc-th-sort" onClick={() => toggleSort("pct")}>
                      Change % {sortBy === "pct" ? (sortAsc ? "↑" : "↓") : ""}
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" className="sc-th-sort" onClick={() => toggleSort("price")}>
                      Price {sortBy === "price" ? (sortAsc ? "↑" : "↓") : ""}
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" className="sc-th-sort" onClick={() => toggleSort("volRatio")}>
                      Vol / 20d {sortBy === "volRatio" ? (sortAsc ? "↑" : "↓") : ""}
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" className="sc-th-sort" onClick={() => toggleSort("volume")}>
                      Volume {sortBy === "volume" ? (sortAsc ? "↑" : "↓") : ""}
                    </button>
                  </th>
                  <th className="num">RSI(14)</th>
                  <th>Sector</th>
                </tr>
              </thead>
              <tbody>
                {visibleEntries.map((e, idx) => {
                  const { row } = e;
                  const metricNode =
                    board === "momentum" ? (
                      <span className={dirClass(dirOf(e.momentumScore ?? NaN))}>
                        {e.momentumScore != null ? fmtNum(e.momentumScore, 2) : "—"}
                      </span>
                    ) : board === "volume" ? (
                      <span>{e.volRatio != null ? `${e.volRatio.toFixed(2)}×` : "—"}</span>
                    ) : (
                      <span className={dirClass(dirOf(e.rsScore ?? NaN))}>
                        {e.rsScore != null ? `${e.rsScore >= 0 ? "+" : "−"}${Math.abs(e.rsScore).toFixed(2)} pp` : "—"}
                      </span>
                    );

                  return (
                    <tr
                      key={row.stock.symbol}
                      className={selected === row.stock.symbol ? "sc-tr-active" : undefined}
                      onClick={() => onOpen(row.stock.symbol)}
                    >
                      <td className="num">{idx + 1}</td>
                      <td>
                        <button
                          type="button"
                          className="sc-sym-btn"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            onOpen(row.stock.symbol);
                          }}
                        >
                          {tickerOf(row.stock.symbol)}
                        </button>
                        <span className="sc-co-name">{row.stock.name}</span>
                      </td>
                      <td className="num">{metricNode}</td>
                      <td className={`num ${dirClass(dirOf(row.pct ?? NaN))}`}>
                        {row.pct != null ? fmtDirPct(row.pct) : "—"}
                      </td>
                      <td className="num">{row.price != null ? fmtCurrency(row.price) : "—"}</td>
                      <td className="num">{e.volRatio != null ? `${e.volRatio.toFixed(2)}×` : "—"}</td>
                      <td className="num">
                        {row.quote?.volume != null ? fmtCompact(row.quote.volume) : "—"}
                      </td>
                      <td className="num">{e.rsi != null ? fmtNum(e.rsi, 1) : "—"}</td>
                      <td>{e.sectorName}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="sc-mobile-cards" aria-label="Screener mobile results">
            {visibleEntries.map((e, idx) => {
              const { row } = e;
              const metricStr =
                board === "momentum"
                  ? e.momentumScore != null
                    ? fmtNum(e.momentumScore, 2)
                    : "—"
                  : board === "volume"
                    ? e.volRatio != null
                      ? `${e.volRatio.toFixed(2)}×`
                      : "—"
                    : e.rsScore != null
                      ? `${e.rsScore >= 0 ? "+" : "−"}${Math.abs(e.rsScore).toFixed(2)} pp`
                      : "—";
              return (
                <button
                  key={row.stock.symbol}
                  type="button"
                  className={`sc-mob-card${selected === row.stock.symbol ? " sc-tr-active" : ""}`}
                  onClick={() => onOpen(row.stock.symbol)}
                >
                  <div className="sc-mob-top">
                    <div className="sc-mob-id">
                      <span className="sc-mob-rank num">#{idx + 1}</span>
                      <div>
                        <strong>{tickerOf(row.stock.symbol)}</strong>
                        <span className="sc-co-name">{row.stock.name}</span>
                      </div>
                    </div>
                    <div className="sc-mob-px num">
                      <strong>{row.price != null ? fmtCurrency(row.price) : "—"}</strong>
                      <span className={dirClass(dirOf(row.pct ?? NaN))}>
                        {row.pct != null ? fmtDirPct(row.pct) : "—"}
                      </span>
                    </div>
                  </div>
                  <div className="sc-mob-metrics num">
                    <div>
                      <span>{board === "momentum" ? "Score" : board === "volume" ? "Vol Ratio" : "Rel Str"}</span>
                      <strong>{metricStr}</strong>
                    </div>
                    <div>
                      <span>Vol/20d</span>
                      <strong>{e.volRatio != null ? `${e.volRatio.toFixed(1)}×` : "—"}</strong>
                    </div>
                    <div>
                      <span>Volume</span>
                      <strong>{row.quote?.volume != null ? fmtCompact(row.quote.volume) : "—"}</strong>
                    </div>
                    <div>
                      <span>RSI</span>
                      <strong>{e.rsi != null ? fmtNum(e.rsi, 0) : "—"}</strong>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {remaining > 0 && (
            <div className="sc-more-wrap">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setLimit((n) => n + 50)}
              >
                Show {Math.min(50, remaining)} more · {remaining} left
              </button>
            </div>
          )}
        </>
      )}

      {/* At a glance + How to read + FAQ */}
      <section className="hm-section hm-guide" aria-label="Screener guide and FAQ">
        <div className="hm-guide-grid">
          <div className="hm-guide-card">
            <h2>At a glance</h2>
            <dl className="hm-glance-dl">
              <div>
                <dt>Universe</dt>
                <dd>NIFTY 500 ({allRows.length} equities, {filteredRows.length} matching current filters)</dd>
              </div>
              <div>
                <dt>Boards</dt>
                <dd>All Stocks, Momentum, Volume anomaly, Relative strength, Sector Rotation</dd>
              </div>
              <div>
                <dt>Filters</dt>
                <dd>Signal tabs, RSI(14) zones, SMA 20/50 trend, sector, and instant symbol search</dd>
              </div>
              <div>
                <dt>Saved &amp; Share</dt>
                <dd>Save screens locally in your browser or copy a shareable URL with active filters</dd>
              </div>
              <div>
                <dt>Updates</dt>
                <dd>{asOfText}</dd>
              </div>
            </dl>
          </div>

          <div className="hm-guide-card">
            <h2>How to read these boards</h2>
            <p className="hm-guide-copy">
              Use <strong>Momentum</strong> to spot price moves backed by higher-than-normal volume,{" "}
              <strong>Volume anomaly</strong> to isolate unusual activity regardless of price direction, and{" "}
              <strong>Relative strength</strong> to find stocks leading or lagging their own sector peers. Click any row
              to open its full OHLCV chart and technical indicators.
            </p>

            <div className="hm-faq-list">
              <details>
                <summary>How is the 20-day average volume calculated?</summary>
                <p>
                  For each stock, the end-of-day pipeline averages daily traded volume over the prior 20 completed NSE
                  sessions. Volume ratio divides today&apos;s volume by that 20-session baseline.
                </p>
              </details>
              <details>
                <summary>What does Relative strength mean here?</summary>
                <p>
                  Relative strength compares a stock&apos;s session percentage change against the equal-weighted average
                  percentage change of its own sector, expressed in percentage points (pp).
                </p>
              </details>
              <details>
                <summary>Do saved screens leave my browser?</summary>
                <p>
                  No. Saved screens are stored only in your browser&apos;s <code>localStorage</code> and never sent to any
                  server.
                </p>
              </details>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
});
