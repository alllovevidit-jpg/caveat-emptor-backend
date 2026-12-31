import { useMemo, useState } from "react";
import { dirClass, dirOf, fmtNum, istTimestamp, tickerOf } from "../lib/format";
import { LivePct, LivePrice } from "./LivePrice";
import { formatEodBadge } from "../lib/freshness";
import { computeTopMovers, sortTopMovers, type TopMoverTab } from "../lib/topMovers";
import type { Analytics, FeedState, Row } from "../types/market";
import { StockAvatar } from "./BrandPrimitives";
import { Badge, Button, Card, EmptyState, Input, PageHeader, PageShell, Popover, Select, Sparkline, Tabs, Toolbar } from "./ui";

type PriceBand = "all" | "lt250" | "250-1000" | "1000-3000" | "gt3000";

export function TopMoversPage({
  rows,
  analytics,
  sectors,
  feed,
  onOpenStock,
  onWorkbenchStock,
}: {
  rows: Row[];
  analytics: Record<string, Analytics>;
  sectors: { name: string; avg: number | null; count: number; advPct: number }[];
  feed: FeedState;
  onOpenStock: (symbol: string) => void;
  onWorkbenchStock: (symbol: string) => void;
}) {
  const [tab, setTab] = useState<TopMoverTab>("momentum");
  const [sector, setSector] = useState<string>("all");
  const [priceBand, setPriceBand] = useState<PriceBand>("all");
  const [query, setQuery] = useState<string>("");
  const [limit, setLimit] = useState<number>(50);
  const [formulaOpen, setFormulaOpen] = useState(false);

  const sectorAvgMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of sectors) {
      if (s.avg !== null) m.set(s.name, s.avg);
    }
    return m;
  }, [sectors]);

  const allSectors = useMemo(
    () => Array.from(new Set(rows.map((r) => r.stock.sector))).sort((a, b) => a.localeCompare(b)),
    [rows],
  );

  const ranked = useMemo(() => {
    const base = computeTopMovers(rows, analytics, sectorAvgMap);
    const filtered = base.filter((e) => {
      if (sector !== "all" && e.row.stock.sector !== sector) return false;
      const px = e.row.price;
      if (priceBand === "lt250" && px >= 250) return false;
      if (priceBand === "250-1000" && (px < 250 || px >= 1000)) return false;
      if (priceBand === "1000-3000" && (px < 1000 || px >= 3000)) return false;
      if (priceBand === "gt3000" && px < 3000) return false;
      const q = query.trim().toLowerCase();
      if (q && !`${e.row.stock.symbol} ${e.row.stock.name} ${e.row.stock.sector}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return sortTopMovers(filtered, tab);
  }, [rows, analytics, sectorAvgMap, sector, priceBand, query, tab]);

  const visible = useMemo(() => ranked.slice(0, limit), [ranked, limit]);
  const remaining = Math.max(0, ranked.length - visible.length);

  const asOfText = feed.eodMeta?.asOf
    ? formatEodBadge(feed.eodMeta)
    : feed.lastQuoteAt
      ? `As of ${istTimestamp(feed.lastQuoteAt)} IST`
      : "End of day";

  return (
    <PageShell>
      <PageHeader
        eyebrow="SESSION RANKINGS"
        title="Top Movers"
        accent="NIFTY 500"
        description={`Ranked by recent price and volume activity. Not investment advice. · ${asOfText}`}
        actions={
          <div className="sd-pop-wrap">
            <Button variant="ghost" size="sm" aria-expanded={formulaOpen} onClick={() => setFormulaOpen((v) => !v)}>
              How the ranking works
            </Button>
            <Popover open={formulaOpen} className="sd-formula-pop">
              <strong>Top Movers Methodology</strong>
              <p>
                <b>Momentum (0–100):</b> Risk-adjusted composite score (6M/30D return vs volatility, 52W-high proximity, SMA20/50 trend, RSI/MACD, and volume impulse).
              </p>
              <p>
                <b>Volume surge:</b> Latest session volume divided by 20-day average volume.
              </p>
              <p>
                <b>Near 52W high / low:</b> Constituents trading within 8% of their 52-week extreme.
              </p>
              <p>Data-only ranking; not a buy or sell recommendation.</p>
            </Popover>
          </div>
        }
      />

      <Tabs
        ariaLabel="Top movers ranking tabs"
        value={tab}
        onChange={(next) => {
          setTab(next);
          setLimit(50);
        }}
        items={[
          { id: "momentum", label: "Momentum" },
          { id: "gainers", label: "Gainers" },
          { id: "losers", label: "Losers" },
          { id: "volume", label: "Volume surge" },
          { id: "near52h", label: "Near 52-week high" },
          { id: "near52l", label: "Near 52-week low" },
        ]}
      />

      <Toolbar>
        <Select
          label="Sector"
          aria-label="Filter movers by sector"
          value={sector}
          onChange={(e) => {
            setSector(e.target.value);
            setLimit(50);
          }}
        >
          <option value="all">All sectors ({allSectors.length})</option>
          {allSectors.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>

        <Select
          label="Price"
          aria-label="Filter movers by price band"
          value={priceBand}
          onChange={(e) => {
            setPriceBand(e.target.value as PriceBand);
            setLimit(50);
          }}
        >
          <option value="all">All prices</option>
          <option value="lt250">Under ₹250</option>
          <option value="250-1000">₹250 – ₹1,000</option>
          <option value="1000-3000">₹1,000 – ₹3,000</option>
          <option value="gt3000">Above ₹3,000</option>
        </Select>

        <Input
          label="Search"
          aria-label="Search symbol or company"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(50);
          }}
          placeholder="Symbol or company…"
        />

        <span className="muted small num" style={{ marginLeft: "auto" }}>
          {fmtNum(ranked.length)} matching
        </span>
      </Toolbar>

      {visible.length === 0 ? (
        <EmptyState
          title="No matching stocks"
          message="Try clearing the sector, price band, or search filter."
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSector("all");
                setPriceBand("all");
                setQuery("");
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <Card variant="flat" className="tm-desktop-table">
            <div className="ov-table-wrap">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th scope="col" className="col-num">#</th>
                    <th scope="col">Stock</th>
                    <th scope="col" className="col-num">Price</th>
                    <th scope="col" className="col-num">Change %</th>
                    <th scope="col" className="col-num">Vol ratio</th>
                    <th scope="col">30D</th>
                    <th scope="col" className="col-num">Momentum</th>
                    <th scope="col">Factual context</th>
                    <th scope="col" className="col-num">Chart</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((e, idx) => {
                    const { row } = e;
                    const d = dirOf(row.pct);
                    const hist30 = (analytics[row.stock.symbol]?.hist ?? []).slice(-30);
                    return (
                      <tr key={row.stock.symbol}>
                        <td className="col-num num muted">{idx + 1}</td>
                        <td>
                          <button type="button" className="tm-stock-btn" onClick={() => onOpenStock(row.stock.symbol)}>
                            <StockAvatar symbol={row.stock.symbol} />
                            <span className="tm-stock-text">
                              <strong>{tickerOf(row.stock.symbol)}</strong>
                              <span>{row.stock.name}</span>
                            </span>
                          </button>
                        </td>
                        <td className="col-num num"><LivePrice value={row.price} prefix="₹" /></td>
                        <td className={`col-num num ${dirClass(d)}`}><LivePct value={row.pct} /></td>
                        <td className="col-num num">{e.volRatio !== null ? `${fmtNum(e.volRatio, 1)}×` : "—"}</td>
                        <td>
                          <Sparkline hist={hist30} dir={d} />
                        </td>
                        <td className={`col-num num ${dirClass(dirOf(e.momentumScore ?? 0))}`}>
                          {e.momentumScore !== null ? fmtNum(e.momentumScore, 1) : "—"}
                        </td>
                        <td>
                          <div className="tm-reasons">
                            {e.reasons.length === 0 ? (
                              <span className="muted small">{row.stock.sector}</span>
                            ) : (
                              e.reasons.map((r) => <Badge key={r}>{r}</Badge>)
                            )}
                          </div>
                        </td>
                        <td className="col-num">
                          <button type="button" className="link small" onClick={() => onWorkbenchStock(row.stock.symbol)}>
                            Chart ↗
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile 2-row Metric Cards (< 768px) */}
          <div className="tm-mobile-cards">
            {visible.map((e, idx) => {
              const { row } = e;
              const d = dirOf(row.pct);
              return (
                <Card key={row.stock.symbol} variant="flat" className="tm-m-card">
                  <div className="tm-m-top">
                    <button type="button" className="tm-stock-btn" onClick={() => onOpenStock(row.stock.symbol)}>
                      <span className="muted num small">#{idx + 1}</span>
                      <StockAvatar symbol={row.stock.symbol} />
                      <span className="tm-stock-text">
                        <strong>{tickerOf(row.stock.symbol)}</strong>
                        <span>{row.stock.name}</span>
                      </span>
                    </button>
                    <div className="tm-m-px num">
                      <strong><LivePrice value={row.price} prefix="₹" /></strong>
                      <span className={dirClass(d)}><LivePct value={row.pct} /></span>
                    </div>
                  </div>
                  <div className="tm-m-bot">
                    <div className="tm-reasons">
                      {e.volRatio !== null && !e.reasons.some((r) => r.includes("vol")) && (
                        <Badge>{fmtNum(e.volRatio, 1)}× vol</Badge>
                      )}
                      {e.reasons.map((r) => (
                        <Badge key={r}>{r}</Badge>
                      ))}
                    </div>
                    <button type="button" className="link small" onClick={() => onWorkbenchStock(row.stock.symbol)}>
                      Chart ↗
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>

          {remaining > 0 && (
            <div className="tm-more-wrap">
              <Button variant="secondary" size="md" onClick={() => setLimit((n) => n + 50)}>
                Show 50 more · {fmtNum(remaining)} left
              </Button>
            </div>
          )}
        </>
      )}
    </PageShell>
  );
}
