import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Analytics, FeedState, Row } from "../types/market";
import { avatarHue, dirClass, dirOf, fmtCurrency, fmtDirPct, fmtNum, istTimestamp, tickerOf } from "../lib/format";
import { formatEodBadge, quoteSourceName } from "../lib/freshness";
import { SegmentedControl } from "./ui";
import {
  fitTile,
  heatmapStepClass,
  slugifySector,
  squarify,
  type HeatmapColorMode,
  type HeatmapSizeMode,
  type TreemapInput,
} from "../lib/treemap";

export interface StockHeatmapProps {
  rows: Row[];
  analytics: Record<string, Analytics>;
  feed: FeedState;
  selected: string | null;
  onOpen: (symbol: string) => void;
  activeSectorSlug?: string | null;
  activeIndexSlug?: string | null;
}

interface TileEntry extends TreemapInput {
  row: Row;
  sectorName: string;
  sectorSlug: string;
  volRatio: number | null;
  pos52: number | null;
  dayRangePct: number | null;
}

interface SectorBucket extends TreemapInput {
  name: string;
  slug: string;
  items: TileEntry[];
  up: number;
  down: number;
  flat: number;
  avgPct: number | null;
  best: Row | null;
  worst: Row | null;
}

interface TooltipState {
  entry: TileEntry;
  x: number;
  y: number;
}

function fmtCompactVol(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || v <= 0) return "—";
  if (v >= 1e7) return `${(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `${(v / 1e5).toFixed(2)} L`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)} K`;
  return fmtNum(v, 0);
}

function tileAriaLabel(entry: TileEntry): string {
  const { row } = entry;
  const sym = tickerOf(row.stock.symbol);
  if (row.pct == null || row.price == null) {
    return `${sym}, ${row.stock.name}, no quote available`;
  }
  const dirWord = row.pct > 0.005 ? "up" : row.pct < -0.005 ? "down" : "unchanged";
  const pctStr = Math.abs(row.pct).toFixed(2);
  const priceStr = fmtNum(row.price, 2);
  if (dirWord === "unchanged") {
    return `${sym}, unchanged, price ${priceStr} rupees`;
  }
  return `${sym}, ${dirWord} ${pctStr} percent, price ${priceStr} rupees`;
}

function dirGlyph(pct: number | null): string {
  if (pct == null) return "";
  if (pct > 0.005) return "▲";
  if (pct < -0.005) return "▼";
  return "–";
}

function computeTileMetrics(row: Row, a?: Analytics): {
  volRatio: number | null;
  pos52: number | null;
  dayRangePct: number | null;
} {
  const q = row.quote;
  const volRatio =
    q?.volume != null && a?.avgVol20 != null && a.avgVol20 > 0
      ? q.volume / a.avgVol20
      : null;
  const pos52 =
    row.price != null &&
    a?.hi52 != null &&
    a?.lo52 != null &&
    a.hi52 > a.lo52
      ? Math.max(0, Math.min(100, ((row.price - a.lo52) / (a.hi52 - a.lo52)) * 100))
      : null;
  const dayRangePct =
    row.price != null &&
    q?.high != null &&
    q?.low != null &&
    q.high > q.low
      ? Math.max(0, Math.min(100, ((row.price - q.low) / (q.high - q.low)) * 100))
      : null;
  return { volRatio, pos52, dayRangePct };
}

const DAY_LEGEND = [
  { cls: "hm-d5", label: "≤ −5%" },
  { cls: "hm-d4", label: "−3 to −5%" },
  { cls: "hm-d3", label: "−1.8 to −3%" },
  { cls: "hm-d2", label: "−0.9 to −1.8%" },
  { cls: "hm-d1", label: "−0.25 to −0.9%" },
  { cls: "hm-flat", label: "Flat" },
  { cls: "hm-u1", label: "+0.25 to +0.9%" },
  { cls: "hm-u2", label: "+0.9 to +1.8%" },
  { cls: "hm-u3", label: "+1.8 to +3%" },
  { cls: "hm-u4", label: "+3 to +5%" },
  { cls: "hm-u5", label: "≥ +5%" },
];

const VOL_LEGEND = [
  { cls: "hm-v0", label: "< 0.75×" },
  { cls: "hm-v1", label: "0.75–1.2×" },
  { cls: "hm-v2", label: "1.2–1.75×" },
  { cls: "hm-v3", label: "1.75–2.5×" },
  { cls: "hm-v4", label: "2.5–4.0×" },
  { cls: "hm-v5", label: "≥ 4.0×" },
];

const POS52_LEGEND = [
  { cls: "hm-d5", label: "< 4% (52W low)" },
  { cls: "hm-d3", label: "10–20%" },
  { cls: "hm-d1", label: "30–40%" },
  { cls: "hm-flat", label: "40–48%" },
  { cls: "hm-u1", label: "48–56%" },
  { cls: "hm-u3", label: "68–80%" },
  { cls: "hm-u5", label: "≥ 92% (52W high)" },
];

export const StockHeatmap = memo(function StockHeatmap({
  rows,
  analytics,
  feed,
  selected,
  onOpen,
  activeSectorSlug,
  activeIndexSlug,
}: StockHeatmapProps) {
  const navigate = useNavigate();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const tileRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const [sizeMode, setSizeMode] = useState<HeatmapSizeMode>("value");
  const [colorMode, setColorMode] = useState<HeatmapColorMode>("day");
  const [tableView, setTableView] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showRail, setShowRail] = useState(true);
  const [stageSize, setStageSize] = useState({ width: 1120, height: 960 });
  const [layoutEpoch, setLayoutEpoch] = useState(() => Math.floor(Date.now() / 60000));
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  useEffect(() => {
    if (!isFullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [isFullscreen]);

  // Measure treemap container with ResizeObserver
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const w = Math.max(280, Math.round(el.clientWidth));
      const vh = typeof window !== "undefined" ? window.innerHeight : 900;
      const h = w < 520 ? 520 : w < 900 ? 640 : Math.max(540, Math.round(vh - 250));
      setStageSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [tableView]);

  // Batch layout recalculation to at most once per minute while live ticks update colors immediately
  useEffect(() => {
    const id = window.setInterval(() => {
      setLayoutEpoch(Math.floor(Date.now() / 60000));
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  // Build available sectors from full rows list
  const allSectors = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows) {
      const name = r.stock.sector || "Other";
      map.set(slugifySector(name), name);
    }
    return Array.from(map.entries())
      .map(([slug, name]) => ({ slug, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);

  const activeSectorObj = useMemo(
    () => (activeSectorSlug ? allSectors.find((s) => s.slug === activeSectorSlug) ?? null : null),
    [allSectors, activeSectorSlug],
  );

  const [subSectorFilter, setSubSectorFilter] = useState<string>("all");

  // Filter rows by active sector slug and optional sub-sector
  const sectorScopedRows = useMemo(() => {
    if (!activeSectorSlug) return rows;
    return rows.filter((r) => slugifySector(r.stock.sector || "Other") === activeSectorSlug);
  }, [rows, activeSectorSlug]);

  const allSubSectors = useMemo(() => {
    const set = new Set<string>();
    for (const r of sectorScopedRows) {
      if (r.stock.subSector) set.add(r.stock.subSector);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [sectorScopedRows]);

  const activeSubSector = subSectorFilter !== "all" && allSubSectors.includes(subSectorFilter) ? subSectorFilter : "all";

  const scopedRows = useMemo(() => {
    if (activeSubSector === "all") return sectorScopedRows;
    return sectorScopedRows.filter((r) => r.stock.subSector === activeSubSector);
  }, [sectorScopedRows, activeSubSector]);

  // Overall breadth counts
  const counts = useMemo(() => {
    let up = 0;
    let down = 0;
    let flat = 0;
    let missing = 0;
    for (const r of scopedRows) {
      if (r.pct == null) {
        missing += 1;
      } else if (r.pct > 0.005) {
        up += 1;
      } else if (r.pct < -0.005) {
        down += 1;
      } else {
        flat += 1;
      }
    }
    return { up, down, flat, missing, total: scopedRows.length };
  }, [scopedRows]);

  // Top movers (5 up, 5 down for the Who Moved the Market rail)
  const topMovers = useMemo(() => {
    const withPct = scopedRows.filter((r) => r.pct != null);
    const up = [...withPct]
      .filter((r) => (r.pct ?? 0) > 0)
      .sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))
      .slice(0, 5);
    const down = [...withPct]
      .filter((r) => (r.pct ?? 0) < 0)
      .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0))
      .slice(0, 5);
    return { up, down };
  }, [scopedRows]);

  // Sorted rank ("Best to worst") entries for equal-tile grid
  const rankedTiles = useMemo(() => {
    if (sizeMode !== "rank") return [];
    const list = scopedRows.map((row) => ({
      row,
      ...computeTileMetrics(row, analytics[row.stock.symbol]),
    }));
    list.sort((a, b) => {
      const av =
        colorMode === "vol"
          ? (a.volRatio ?? -Infinity)
          : colorMode === "pos52"
            ? (a.pos52 ?? -Infinity)
            : (a.row.pct ?? -Infinity);
      const bv =
        colorMode === "vol"
          ? (b.volRatio ?? -Infinity)
          : colorMode === "pos52"
            ? (b.pos52 ?? -Infinity)
            : (b.row.pct ?? -Infinity);
      return bv - av;
    });
    return list;
  }, [sizeMode, colorMode, scopedRows, analytics]);

  // Sector buckets with breadth stats (sorted best first)
  const sectorBuckets = useMemo<SectorBucket[]>(() => {
    const map = new Map<string, Row[]>();
    for (const r of scopedRows) {
      const name = r.stock.sector || "Other";
      const list = map.get(name);
      if (list) list.push(r);
      else map.set(name, [r]);
    }
    const out: SectorBucket[] = [];
    for (const [name, list] of map.entries()) {
      const slug = slugifySector(name);
      let up = 0;
      let down = 0;
      let flat = 0;
      let sumPct = 0;
      let pctCount = 0;
      let best: Row | null = null;
      let worst: Row | null = null;
      let sectorVal = 0;

      const items: TileEntry[] = list.map((r) => {
        const metrics = computeTileMetrics(r, analytics[r.stock.symbol]);
        if (r.pct != null) {
          sumPct += r.pct;
          pctCount += 1;
          if (r.pct > 0.005) up += 1;
          else if (r.pct < -0.005) down += 1;
          else flat += 1;
          if (!best || (r.pct > (best.pct ?? -Infinity))) best = r;
          if (!worst || (r.pct < (worst.pct ?? Infinity))) worst = r;
        }
        const traded =
          r.price != null && r.quote?.volume != null && r.price > 0 && r.quote.volume > 0
            ? Math.sqrt(r.price * r.quote.volume)
            : 1;
        const val = sizeMode === "equal" ? 1 : Math.max(traded, 1);
        sectorVal += val;
        return {
          id: r.stock.symbol,
          value: val,
          row: r,
          sectorName: name,
          sectorSlug: slug,
          ...metrics,
        };
      });

      items.sort((a, b) => b.value - a.value);
      out.push({
        id: slug,
        value: Math.max(sectorVal, 1),
        name,
        slug,
        items,
        up,
        down,
        flat,
        avgPct: pctCount > 0 ? sumPct / pctCount : null,
        best,
        worst,
      });
    }
    return out.sort((a, b) => (b.avgPct ?? -999) - (a.avgPct ?? -999));
  }, [scopedRows, analytics, sizeMode]);

  // Memoize treemap geometry against layoutEpoch so live ticks re-color without re-layouting every 250ms
  const latestBucketsRef = useRef<SectorBucket[]>(sectorBuckets);
  latestBucketsRef.current = sectorBuckets;
  const layoutKey = `${sizeMode}|${activeSectorSlug ?? ""}|${activeSubSector}|${stageSize.width}x${stageSize.height}|${layoutEpoch}|${scopedRows.length}`;

  // Latest row lookup for live colour/price updates over stable geometry
  const liveTileMap = useMemo(() => {
    const m = new Map<string, TileEntry>();
    for (const b of sectorBuckets) {
      for (const item of b.items) m.set(item.id, item);
    }
    return m;
  }, [sectorBuckets]);

  const liveSectorStats = useMemo(() => {
    const m = new Map<string, SectorBucket>();
    for (const b of sectorBuckets) m.set(b.slug, b);
    return m;
  }, [sectorBuckets]);

  const layout = useMemo(() => {
    if (!layoutKey) return [];
    const buckets = latestBucketsRef.current;
    const sectorRects = squarify(buckets, stageSize.width, stageSize.height, 0, 0);
    return sectorRects.map((sr) => {
      const showHead = sr.w >= 76 && sr.h >= 46;
      const headH = showHead ? 24 : 0;
      const innerW = Math.max(1, sr.w - 4);
      const innerH = Math.max(1, sr.h - headH - 4);
      const tileRects = squarify(sr.item.items, innerW, innerH, 2, headH + 2);
      return {
        sector: sr.item,
        x: sr.x,
        y: sr.y,
        w: sr.w,
        h: sr.h,
        showHead,
        tiles: tileRects,
      };
    });
  }, [layoutKey, stageSize.width, stageSize.height]);

  // Flat list of rendered tile coordinates for spatial arrow-key navigation
  const flatTilePositions = useMemo(() => {
    const list: Array<{ symbol: string; cx: number; cy: number }> = [];
    for (const sec of layout) {
      for (const t of sec.tiles) {
        list.push({
          symbol: t.item.id,
          cx: sec.x + t.x + t.w / 2,
          cy: sec.y + t.y + t.h / 2,
        });
      }
    }
    return list;
  }, [layout]);

  const handleTileKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, symbol: string) => {
      const dirs: Record<string, { dx: number; dy: number }> = {
        ArrowRight: { dx: 1, dy: 0 },
        ArrowLeft: { dx: -1, dy: 0 },
        ArrowDown: { dx: 0, dy: 1 },
        ArrowUp: { dx: 0, dy: -1 },
      };
      const dir = dirs[e.key];
      if (!dir) return;
      e.preventDefault();
      const cur = flatTilePositions.find((p) => p.symbol === symbol);
      if (!cur) return;
      let bestSym: string | null = null;
      let bestScore = Infinity;
      for (const cand of flatTilePositions) {
        if (cand.symbol === symbol) continue;
        const vx = cand.cx - cur.cx;
        const vy = cand.cy - cur.cy;
        const proj = vx * dir.dx + vy * dir.dy;
        if (proj <= 2) continue;
        const ortho = Math.abs(vx * dir.dy + vy * dir.dx);
        const score = proj + ortho * 2.2;
        if (score < bestScore) {
          bestScore = score;
          bestSym = cand.symbol;
        }
      }
      if (!bestSym && flatTilePositions.length > 1) {
        const idx = flatTilePositions.findIndex((p) => p.symbol === symbol);
        const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
        bestSym = flatTilePositions[(idx + step + flatTilePositions.length) % flatTilePositions.length].symbol;
      }
      if (bestSym) {
        tileRefs.current.get(bestSym)?.focus();
      }
    },
    [flatTilePositions],
  );

  const asOfText = useMemo(() => {
    if (feed.source === "eod" && feed.eodMeta) {
      return formatEodBadge(feed.eodMeta);
    }
    if (feed.lastQuoteAt) {
      return `As of ${istTimestamp(feed.lastQuoteAt)}`;
    }
    return "End-of-day snapshot";
  }, [feed.source, feed.eodMeta, feed.lastQuoteAt]);

  const legendItems = colorMode === "day" ? DAY_LEGEND : colorMode === "vol" ? VOL_LEGEND : POS52_LEGEND;

  const setTileRef = useCallback((symbol: string, el: HTMLButtonElement | null) => {
    if (el) tileRefs.current.set(symbol, el);
    else tileRefs.current.delete(symbol);
  }, []);

  return (
    <div className={`hm-wrap${isFullscreen ? " hm-fullscreen" : ""}`}>
      {/* Summary & controls bar */}
      <div className="hm-bar" role="region" aria-label="Heatmap controls and breadth">
        <div className="hm-controls-row">
          <SegmentedControl
            ariaLabel="Heatmap view mode"
            value={tableView ? "table" : "heatmap"}
            onChange={(next) => {
              setTooltip(null);
              setTableView(next === "table");
            }}
            options={[
              { value: "heatmap", label: "Heatmap" },
              { value: "table", label: "Table" },
            ]}
          />

          <label className="select-wrap">
            <span>Index</span>
            <select
              aria-label="Heatmap index"
              value="nifty-500"
              onChange={(e) => {
                if (e.target.value === "nifty-500") navigate("/heatmap");
              }}
            >
              <option value="nifty-500">Nifty 500 ({rows.length})</option>
            </select>
          </label>

          <label className="select-wrap">
            <span>Sector</span>
            <select
              aria-label="Heatmap sector"
              value={activeSectorSlug || "all"}
              onChange={(e) => {
                const v = e.target.value;
                setSubSectorFilter("all");
                navigate(v === "all" ? "/heatmap" : `/heatmap/sector/${v}`);
              }}
            >
              <option value="all">All sectors ({allSectors.length})</option>
              {allSectors.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <label className="select-wrap">
            <span>Sub-sector</span>
            <select
              aria-label="Heatmap sub-sector"
              value={activeSubSector}
              onChange={(e) => setSubSectorFilter(e.target.value)}
            >
              <option value="all">All ({allSubSectors.length})</option>
              {allSubSectors.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </label>

          <label className="select-wrap">
            <span>Size</span>
            <select
              aria-label="Tile size metric"
              value={sizeMode}
              onChange={(e) => setSizeMode(e.target.value as HeatmapSizeMode)}
            >
              <option value="value">Traded value</option>
              <option value="equal">Equal</option>
              <option value="rank">Best to worst</option>
              <option value="mcap" disabled title="Market-cap data is not available yet">
                Market cap (unavailable)
              </option>
            </select>
          </label>

          <label className="select-wrap">
            <span>Colour</span>
            <select
              aria-label="Tile colour metric"
              value={colorMode}
              onChange={(e) => setColorMode(e.target.value as HeatmapColorMode)}
            >
              <option value="day">Day %</option>
              <option value="vol">Volume ratio</option>
              <option value="pos52">52W position</option>
            </select>
          </label>

          <button
            type="button"
            className="hm-fs-btn"
            onClick={() => setShowRail((v) => !v)}
            aria-pressed={showRail}
          >
            {showRail ? "Hide movers" : "Show movers"}
          </button>

          <button
            type="button"
            className="hm-fs-btn"
            onClick={() => setIsFullscreen((v) => !v)}
            aria-pressed={isFullscreen}
          >
            {isFullscreen ? "Exit fullscreen" : "Fullscreen"}
          </button>
        </div>

        <div className="hm-status-row">
          <div className="hm-counts" aria-label="Market breadth counts">
            <span className="hm-count-pill pos">▲ {counts.up} Gainers</span>
            <span className="hm-count-pill neg">▼ {counts.down} Losers</span>
            <span className="hm-count-pill flat">– {counts.flat} Unchanged</span>
          </div>
          <span className="hm-note">
            Mode = {sizeMode === "value" ? "√(traded value)" : sizeMode === "rank" ? "best → worst" : "equal"} · {asOfText}
          </span>
        </div>

        <div className="hm-legend" aria-label="Heatmap colour scale">
          {legendItems.map((it) => (
            <span key={it.label} className="hm-leg-item">
              <span className={`hm-swatch ${it.cls}`} aria-hidden="true" />
              <span>{it.label}</span>
            </span>
          ))}
        </div>

        {activeIndexSlug && activeIndexSlug !== "nifty-500" && (
          <p className="hm-note" role="status">
            Sub-index constituent lists are not in the current dataset; showing the full Nifty 500 universe.
          </p>
        )}
      </div>

      {/* Main treemap, Best-to-Worst rank grid, or accessible table view + Who Moved rail */}
      <div className={`hm-shell${!showRail ? " hm-shell-wide" : ""}`}>
      {tableView ? (
        <div className="hm-table-wrap">
          <table className="hm-breadth-table">
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Company</th>
                <th>Sector</th>
                <th className="num">Price</th>
                <th className="num">Change %</th>
                <th className="num">Volume</th>
                <th className="num">Vol Ratio</th>
                <th className="num">52W Pos</th>
              </tr>
            </thead>
            <tbody>
              {scopedRows.slice(0, 120).map((r) => {
                const m = computeTileMetrics(r, analytics[r.stock.symbol]);
                return (
                  <tr
                    key={r.stock.symbol}
                    className={selected === r.stock.symbol ? "hm-tr-active" : undefined}
                    onClick={() => onOpen(r.stock.symbol)}
                  >
                    <td>
                      <button
                        type="button"
                        className="hm-tbl-sym"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpen(r.stock.symbol);
                        }}
                      >
                        {tickerOf(r.stock.symbol)}
                      </button>
                    </td>
                    <td>{r.stock.name}</td>
                    <td>{r.stock.sector}</td>
                    <td className="num">{fmtCurrency(r.price)}</td>
                    <td className={`num ${dirClass(dirOf(r.pct))}`}>{fmtDirPct(r.pct)}</td>
                    <td className="num">{fmtCompactVol(r.quote?.volume)}</td>
                    <td className="num">{m.volRatio != null ? `${m.volRatio.toFixed(2)}×` : "—"}</td>
                    <td className="num">{m.pos52 != null ? `${m.pos52.toFixed(0)}%` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {scopedRows.length > 120 && (
            <p className="hm-note hm-tbl-cap">
              Showing first 120 of {scopedRows.length} stocks in table mode. Filter by sector to inspect any group in full.
            </p>
          )}
        </div>
      ) : sizeMode === "rank" ? (
        <div className="hm-rank-grid" role="region" aria-label="Stocks sorted best to worst">
          {rankedTiles.map((live) => {
            const { row } = live;
            const stepCls = heatmapStepClass(colorMode, {
              pct: row.pct ?? 0,
              hasQuote: row.pct != null,
              volRatio: live.volRatio,
              pos52: live.pos52,
            });
            const sym = tickerOf(row.stock.symbol);
            const metricText =
              colorMode === "vol"
                ? live.volRatio != null
                  ? `${live.volRatio.toFixed(1)}×`
                  : "—"
                : colorMode === "pos52"
                  ? live.pos52 != null
                    ? `${live.pos52.toFixed(0)}%`
                    : "—"
                  : row.pct != null
                    ? `${dirGlyph(row.pct)} ${Math.abs(row.pct).toFixed(2)}%`
                    : "—";
            return (
              <button
                key={row.stock.symbol}
                type="button"
                className={`hm-rank-tile ${stepCls}${selected === row.stock.symbol ? " hm-tile-active" : ""}`}
                onClick={() => onOpen(row.stock.symbol)}
                aria-label={tileAriaLabel({
                  id: row.stock.symbol,
                  value: 1,
                  row,
                  sectorName: row.stock.sector || "Other",
                  sectorSlug: slugifySector(row.stock.sector || "Other"),
                  volRatio: live.volRatio,
                  pos52: live.pos52,
                  dayRangePct: live.dayRangePct,
                })}
              >
                <span
                  className="hm-tile-medallion"
                  style={{
                    width: 24,
                    height: 24,
                    fontSize: 9.5,
                    background: `linear-gradient(145deg, hsl(${avatarHue(sym)}, 68%, 42%), hsl(${avatarHue(sym)}, 62%, 24%))`,
                  }}
                  aria-hidden="true"
                >
                  {sym.slice(0, 2)}
                </span>
                <b>{sym}</b>
                <span>{metricText}</span>
                {row.price != null && <small>{fmtCurrency(row.price)}</small>}
              </button>
            );
          })}
        </div>
      ) : (
        <div
          ref={stageRef}
          className="hm-stage"
          style={{ height: `${stageSize.height}px` }}
          role="region"
          aria-label={activeSectorObj ? `${activeSectorObj.name} treemap` : "Nifty 500 sector treemap"}
          onMouseLeave={() => setTooltip(null)}
        >
          {layout.map((sec) => {
            const liveSec = liveSectorStats.get(sec.sector.slug) ?? sec.sector;
            return (
              <div
                key={sec.sector.slug}
                className="hm-sec-box"
                style={{
                  left: `${sec.x}px`,
                  top: `${sec.y}px`,
                  width: `${sec.w}px`,
                  height: `${sec.h}px`,
                }}
              >
                {sec.showHead && (
                  <button
                    type="button"
                    className="hm-sec-head-link"
                    onClick={() =>
                      navigate(
                        activeSectorSlug === sec.sector.slug
                          ? "/heatmap"
                          : `/heatmap/sector/${sec.sector.slug}`,
                      )
                    }
                    title={
                      activeSectorSlug === sec.sector.slug
                        ? "Back to all sectors"
                        : `Filter heatmap to ${sec.sector.name}`
                    }
                  >
                    <span className="hm-sec-title">{sec.sector.name}</span>
                    {sec.w >= 170 && (
                      <span className="hm-sec-meta">
                        {liveSec.items.length} · ▲{liveSec.up} ▼{liveSec.down}
                      </span>
                    )}
                  </button>
                )}

                {sec.tiles.map((t) => {
                  const live = liveTileMap.get(t.item.id) ?? t.item;
                  const { row } = live;
                  const stepCls = heatmapStepClass(colorMode, {
                    pct: row.pct ?? 0,
                    hasQuote: row.pct != null,
                    volRatio: live.volRatio,
                    pos52: live.pos52,
                  });
                  const sym = tickerOf(row.stock.symbol);
                  const lod = fitTile(t.w, t.h, sym);
                  const metricText =
                    colorMode === "vol"
                      ? live.volRatio != null
                        ? `${live.volRatio.toFixed(1)}×`
                        : "—"
                      : colorMode === "pos52"
                        ? live.pos52 != null
                          ? `${live.pos52.toFixed(0)}%`
                          : "—"
                        : row.pct != null
                          ? `${dirGlyph(row.pct)} ${Math.abs(row.pct).toFixed(2)}%`
                          : "—";

                  const absX = sec.x + t.x;
                  const absY = sec.y + t.y;

                  return (
                    <button
                      key={row.stock.symbol}
                      ref={(el) => setTileRef(row.stock.symbol, el)}
                      type="button"
                      className={`hm-tile ${stepCls}${selected === row.stock.symbol ? " hm-tile-active" : ""}`}
                      style={{
                        left: `${t.x}px`,
                        top: `${t.y}px`,
                        width: `${t.w}px`,
                        height: `${t.h}px`,
                      }}
                      aria-label={tileAriaLabel(live)}
                      onClick={() => onOpen(row.stock.symbol)}
                      onKeyDown={(e) => handleTileKeyDown(e, row.stock.symbol)}
                      onMouseEnter={() =>
                        setTooltip({
                          entry: live,
                          x: absX + t.w / 2,
                          y: absY,
                        })
                      }
                      onFocus={() =>
                        setTooltip({
                          entry: live,
                          x: absX + t.w / 2,
                          y: absY,
                        })
                      }
                      onBlur={() => setTooltip((prev) => (prev?.entry.id === live.id ? null : prev))}
                    >
                      {lod.markSize > 0 && (
                        <span
                          className="hm-tile-medallion"
                          style={{
                            width: lod.markSize,
                            height: lod.markSize,
                            fontSize: lod.markFont,
                            marginBottom: lod.showTicker ? lod.markGap : 0,
                            borderWidth: lod.markSize >= 20 ? 1.5 : 1,
                            background: `linear-gradient(145deg, hsl(${avatarHue(sym)}, 68%, 42%), hsl(${avatarHue(sym)}, 62%, 24%))`,
                          }}
                          aria-hidden="true"
                        >
                          {lod.markSize >= 16 ? sym.slice(0, 2) : sym.slice(0, 1)}
                        </span>
                      )}
                      {lod.showTicker && (
                        <span className="hm-tile-sym" style={{ fontSize: lod.symPx }}>
                          {sym}
                        </span>
                      )}
                      {lod.showMini && (
                        <span className="hm-tile-mini" aria-hidden="true">
                          {lod.miniLabel}
                        </span>
                      )}
                      {lod.showCompany && (
                        <span className="hm-tile-co">{row.stock.name}</span>
                      )}
                      {lod.showMetric && (
                        <span className="hm-tile-pct" style={{ fontSize: lod.metricPx }}>
                          {metricText}
                        </span>
                      )}
                      {lod.showPrice && row.price != null && (
                        <span className="hm-tile-px" style={{ fontSize: lod.pricePx }}>
                          {fmtCurrency(row.price)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}

          {tooltip && (
            <div
              className="hm-tooltip"
              role="status"
              style={{
                left: `${Math.min(Math.max(12, tooltip.x - 135), Math.max(12, stageSize.width - 286))}px`,
                top: `${tooltip.y > 220 ? tooltip.y - 212 : tooltip.y + 32}px`,
              }}
            >
              <div className="hm-tt-head">
                <div className="hm-tt-id">
                  <span
                    className="hm-tt-avatar"
                    style={{ background: `hsla(${avatarHue(tickerOf(tooltip.entry.row.stock.symbol))}, 58%, 36%, 0.92)` }}
                    aria-hidden="true"
                  >
                    {tickerOf(tooltip.entry.row.stock.symbol).slice(0, 2)}
                  </span>
                  <strong>{tickerOf(tooltip.entry.row.stock.symbol)}</strong>
                </div>
                <span className={dirClass(dirOf(tooltip.entry.row.pct))}>
                  {fmtDirPct(tooltip.entry.row.pct)}
                </span>
              </div>
              <div className="hm-tt-name">{tooltip.entry.row.stock.name}</div>
              <div className="hm-tt-sec">{tooltip.entry.sectorName}</div>
              <dl className="hm-tt-grid">
                <div>
                  <dt>Price</dt>
                  <dd>{fmtCurrency(tooltip.entry.row.price)}</dd>
                </div>
                <div>
                  <dt>Prev close</dt>
                  <dd>{tooltip.entry.row.quote?.prevClose != null ? fmtCurrency(tooltip.entry.row.quote.prevClose) : "—"}</dd>
                </div>
                <div>
                  <dt>Open</dt>
                  <dd>{tooltip.entry.row.quote?.open != null ? fmtCurrency(tooltip.entry.row.quote.open) : "—"}</dd>
                </div>
                <div>
                  <dt>Volume</dt>
                  <dd>{fmtCompactVol(tooltip.entry.row.quote?.volume)}</dd>
                </div>
              </dl>
              {tooltip.entry.dayRangePct != null && tooltip.entry.row.quote && (
                <div className="hm-tt-range">
                  <div className="hm-tt-range-lbl num">
                    <span>L {fmtNum(tooltip.entry.row.quote.low, 1)}</span>
                    <span>Day range</span>
                    <span>H {fmtNum(tooltip.entry.row.quote.high, 1)}</span>
                  </div>
                  <div className="hm-tt-range-track">
                    <span className="hm-tt-range-dot" style={{ left: `${tooltip.entry.dayRangePct}%` }} />
                  </div>
                </div>
              )}
              <div className="hm-tt-foot">
                {quoteSourceName(tooltip.entry.row.quote?.source, tooltip.entry.row.quote?.exchange)} · Click to open chart →
              </div>
            </div>
          )}
        </div>
      )}

      {showRail && (
        <aside className="hm-rail" aria-label="Top market movers">
          <div className="hm-rail-head">
            <div>
              <h3>Market Movers</h3>
              <p className="hm-rail-sub">Strongest &amp; weakest in current view</p>
            </div>
          </div>
          <div className="hm-rail-groups">
            <div className="hm-rail-group">
              <h4>Pushed it up</h4>
              <div className="hm-rail-list">
                {topMovers.up.length === 0 ? (
                  <p className="hm-note">No gainers in view.</p>
                ) : (
                  topMovers.up.map((r) => (
                    <button
                      key={r.stock.symbol}
                      type="button"
                      className="hm-rail-row"
                      onClick={() => onOpen(r.stock.symbol)}
                    >
                      <span className="hm-rail-id">
                        <span
                          className="hm-rail-logo"
                          style={{
                            background: `linear-gradient(145deg, hsl(${avatarHue(tickerOf(r.stock.symbol))}, 68%, 42%), hsl(${avatarHue(tickerOf(r.stock.symbol))}, 62%, 24%))`,
                          }}
                          aria-hidden="true"
                        >
                          {tickerOf(r.stock.symbol).slice(0, 2)}
                        </span>
                        <span className="hm-rail-sym">
                          <b>{tickerOf(r.stock.symbol)}</b>
                          <small>{r.stock.sector}</small>
                        </span>
                      </span>
                      <span className={`hm-rail-pct ${dirClass(dirOf(r.pct))}`}>
                        {fmtDirPct(r.pct)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
            <div className="hm-rail-group">
              <h4>Pulled it down</h4>
              <div className="hm-rail-list">
                {topMovers.down.length === 0 ? (
                  <p className="hm-note">No losers in view.</p>
                ) : (
                  topMovers.down.map((r) => (
                    <button
                      key={r.stock.symbol}
                      type="button"
                      className="hm-rail-row"
                      onClick={() => onOpen(r.stock.symbol)}
                    >
                      <span className="hm-rail-id">
                        <span
                          className="hm-rail-logo"
                          style={{
                            background: `linear-gradient(145deg, hsl(${avatarHue(tickerOf(r.stock.symbol))}, 68%, 42%), hsl(${avatarHue(tickerOf(r.stock.symbol))}, 62%, 24%))`,
                          }}
                          aria-hidden="true"
                        >
                          {tickerOf(r.stock.symbol).slice(0, 2)}
                        </span>
                        <span className="hm-rail-sym">
                          <b>{tickerOf(r.stock.symbol)}</b>
                          <small>{r.stock.sector}</small>
                        </span>
                      </span>
                      <span className={`hm-rail-pct ${dirClass(dirOf(r.pct))}`}>
                        {fmtDirPct(r.pct)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </aside>
      )}
      </div>

      {/* Top Movers (4 up, 4 down) */}
      <section className="hm-section" aria-label="Top movers">
        <div className="hm-sec-caption">
          <h2>Top movers</h2>
          <span className="hm-note">{asOfText}</span>
        </div>
        <div className="hm-movers-split">
          <div className="hm-mover-col">
            <h3 className="pos">▲ Top 4 gainers</h3>
            <div className="hm-mover-list">
              {topMovers.up.map((r) => (
                <button
                  key={r.stock.symbol}
                  type="button"
                  className="hm-mover-row"
                  onClick={() => onOpen(r.stock.symbol)}
                >
                  <span className="hm-mover-sym">{tickerOf(r.stock.symbol)}</span>
                  <span className="hm-mover-name">{r.stock.name}</span>
                  <span className="hm-mover-px">{fmtCurrency(r.price)}</span>
                  <span className="hm-mover-pct pos">{fmtDirPct(r.pct)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="hm-mover-col">
            <h3 className="neg">▼ Top 4 losers</h3>
            <div className="hm-mover-list">
              {topMovers.down.map((r) => (
                <button
                  key={r.stock.symbol}
                  type="button"
                  className="hm-mover-row"
                  onClick={() => onOpen(r.stock.symbol)}
                >
                  <span className="hm-mover-sym">{tickerOf(r.stock.symbol)}</span>
                  <span className="hm-mover-name">{r.stock.name}</span>
                  <span className="hm-mover-px">{fmtCurrency(r.price)}</span>
                  <span className="hm-mover-pct neg">{fmtDirPct(r.pct)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Breadth by sector (Sectors, best first) */}
      <section className="hm-section" aria-label="Breadth by sector">
        <div className="hm-sec-caption">
          <h2>Breadth by sector</h2>
          <span className="hm-note">Sorted best average return first · Click a sector to filter</span>
        </div>
        <div className="hm-table-wrap">
          <table className="hm-breadth-table">
            <thead>
              <tr>
                <th>Sector</th>
                <th className="num">Stocks</th>
                <th className="num">Advancers</th>
                <th className="num">Decliners</th>
                <th className="num">Avg %</th>
                <th>Best</th>
                <th>Worst</th>
              </tr>
            </thead>
            <tbody>
              {sectorBuckets.map((sec) => (
                <tr key={sec.slug}>
                  <td>
                    <button
                      type="button"
                      className="hm-tbl-sym"
                      onClick={() =>
                        navigate(
                          activeSectorSlug === sec.slug
                            ? "/heatmap"
                            : `/heatmap/sector/${sec.slug}`,
                        )
                      }
                    >
                      {sec.name}
                    </button>
                  </td>
                  <td className="num">{sec.items.length}</td>
                  <td className="num pos">▲ {sec.up}</td>
                  <td className="num neg">▼ {sec.down}</td>
                  <td className={`num ${dirClass(dirOf(sec.avgPct ?? NaN))}`}>
                    {sec.avgPct != null ? fmtDirPct(sec.avgPct) : "—"}
                  </td>
                  <td>
                    {sec.best ? (
                      <button
                        type="button"
                        className="hm-tbl-sym"
                        onClick={() => onOpen(sec.best!.stock.symbol)}
                      >
                        {tickerOf(sec.best.stock.symbol)}{" "}
                        <span className="pos">{fmtDirPct(sec.best.pct)}</span>
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {sec.worst ? (
                      <button
                        type="button"
                        className="hm-tbl-sym"
                        onClick={() => onOpen(sec.worst!.stock.symbol)}
                      >
                        {tickerOf(sec.worst.stock.symbol)}{" "}
                        <span className="neg">{fmtDirPct(sec.worst.pct)}</span>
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
      </section>

      {/* At a glance + How to read + FAQ */}
      <section className="hm-section hm-guide" aria-label="Heatmap guide and FAQ">
        <div className="hm-guide-grid">
          <div className="hm-guide-card">
            <h2>At a glance</h2>
            <dl className="hm-glance-dl">
              <div>
                <dt>Universe</dt>
                <dd>NIFTY 500 ({rows.length} equities across {allSectors.length} sectors)</dd>
              </div>
              <div>
                <dt>Tile size</dt>
                <dd>Equal or √(traded value = price × volume); market cap is not in this dataset</dd>
              </div>
              <div>
                <dt>Colour modes</dt>
                <dd>Day % change, 20-day volume ratio, or 52-week range position</dd>
              </div>
              <div>
                <dt>Updates</dt>
                <dd>Colours refresh with live ticks; treemap layout settles at most once per minute</dd>
              </div>
              <div>
                <dt>Keyboard</dt>
                <dd>Arrow keys move between tiles; Enter opens the stock chart drawer</dd>
              </div>
            </dl>
          </div>

          <div className="hm-guide-card">
            <h2>How to read this heatmap</h2>
            <p className="hm-guide-copy">
              Each outer box groups stocks from the same industry sector, sorted from strongest to weakest average
              session move. Inside each sector, larger tiles represent higher rupee traded value when{" "}
              <strong>Traded value</strong> sizing is active, or identical areas in <strong>Equal</strong> mode.
              Discrete colour steps separate noise (±0.5%) from broad directional moves (±1% and ±3%+).
            </p>

            <div className="hm-faq-list">
              <details>
                <summary>Why is tile area based on traded value instead of market cap?</summary>
                <p>
                  Caveat Emptor uses official NSE end-of-day archive files and public feeds that do not include
                  free-float market capitalisation. Traded value (price × volume) uses real observed session
                  activity without inventing cap numbers.
                </p>
              </details>
              <details>
                <summary>Why does the layout not jump on every live price tick?</summary>
                <p>
                  Recalculating a squarified treemap on every tick makes tiles shift under your cursor. Colours
                  update immediately as quotes arrive, while tile geometry refreshes at most once per minute.
                </p>
              </details>
              <details>
                <summary>How can I inspect all stocks without using the visual map?</summary>
                <p>
                  Use the <strong>View as table</strong> button above the map to switch to a keyboard-sortable
                  tabular view, or filter to a single sector using the dropdown or any sector header.
                </p>
              </details>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
});
