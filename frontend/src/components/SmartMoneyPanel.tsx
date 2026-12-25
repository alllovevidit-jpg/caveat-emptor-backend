import { memo, useMemo, useState } from "react";
import { useFnoOi, useInstitutionalFlow } from "../hooks/useMarketModules";
import { dirClass, dirOf, fmtCompact, fmtCrore, fmtCurrency, fmtDirPct, fmtNum, tickerOf } from "../lib/format";
import { computeSmartMoneyFootprint } from "../lib/smartMoney";
import type { Analytics, Row } from "../types/market";

type SmTab = "footprint" | "fiidii" | "fno";

export const SmartMoneyPanel = memo(function SmartMoneyPanel({
  rows,
  analytics,
  onOpenStock,
}: {
  rows: Row[];
  analytics: Record<string, Analytics>;
  onOpenStock: (symbol: string) => void;
}) {
  const [tab, setTab] = useState<SmTab>("footprint");
  const institutional = useInstitutionalFlow();
  const fno = useFnoOi();

  const footprint = useMemo(() => computeSmartMoneyFootprint(rows, analytics), [rows, analytics]);
  const hasFiiDii = Boolean(institutional.data?.fiiDii?.length);
  const hasDeals = Boolean(institutional.data?.largeDeals?.length);

  return (
    <section className="ce-sm-card" aria-label="Smart Money and Institutional Flow Tracker">
      <div className="ce-mood-top">
        <div>
          <div className="ce-eyebrow">
            <span className="ce-dot" style={{ background: "var(--gold)" }} aria-hidden="true" />
            Smart Money &amp; Institutional Flow
          </div>
          <p className="ce-mood-sub">
            Live NIFTY 500 volume footprint, official NSE FII/DII cash activity, bulk/block deals &amp; F&amp;O OI
          </p>
        </div>

        <div className="ce-sm-tabs" role="tablist" aria-label="Institutional flow views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "footprint"}
            className={`ce-pill-btn${tab === "footprint" ? " ce-pill-accent" : ""}`}
            onClick={() => setTab("footprint")}
          >
            Volume Footprint
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "fiidii"}
            className={`ce-pill-btn${tab === "fiidii" ? " ce-pill-accent" : ""}`}
            onClick={() => setTab("fiidii")}
          >
            FII / DII{hasFiiDii ? " •" : ""}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "fno"}
            className={`ce-pill-btn${tab === "fno" ? " ce-pill-accent" : ""}`}
            onClick={() => setTab("fno")}
          >
            F&amp;O OI / PCR
          </button>
        </div>
      </div>

      {tab === "footprint" && (
        <div className="ce-sm-grid">
          <div className="ce-sm-col">
            <div className="ce-pillars-head">
              <span>Accumulation Footprint</span>
              <span className="muted small">High vol · near high</span>
            </div>
            {footprint.accumulation.length === 0 ? (
              <div className="ce-empty-note">Waiting for live volume &amp; 20D average data…</div>
            ) : (
              <ul className="ce-sm-list">
                {footprint.accumulation.map((item) => {
                  const sym = tickerOf(item.row.stock.symbol);
                  return (
                    <li key={item.row.stock.symbol}>
                      <button type="button" className="ce-sm-row" onClick={() => onOpenStock(item.row.stock.symbol)}>
                        <span className="ce-sm-sym">
                          <strong>{sym}</strong>
                          <small className="muted num">₹{fmtNum(item.turnoverCr, 0)} Cr · {fmtNum(item.volRatio, 1)}× vol</small>
                        </span>
                        <span className="ce-sm-val num">
                          <span>{fmtCurrency(item.row.price)}</span>
                          <span className={dirClass(dirOf(item.row.pct))}>{fmtDirPct(item.row.pct)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="ce-sm-col">
            <div className="ce-pillars-head">
              <span>Distribution Footprint</span>
              <span className="muted small">High vol · near low</span>
            </div>
            {footprint.distribution.length === 0 ? (
              <div className="ce-empty-note">Waiting for live volume &amp; 20D average data…</div>
            ) : (
              <ul className="ce-sm-list">
                {footprint.distribution.map((item) => {
                  const sym = tickerOf(item.row.stock.symbol);
                  return (
                    <li key={item.row.stock.symbol}>
                      <button type="button" className="ce-sm-row" onClick={() => onOpenStock(item.row.stock.symbol)}>
                        <span className="ce-sm-sym">
                          <strong>{sym}</strong>
                          <small className="muted num">₹{fmtNum(item.turnoverCr, 0)} Cr · {fmtNum(item.volRatio, 1)}× vol</small>
                        </span>
                        <span className="ce-sm-val num">
                          <span>{fmtCurrency(item.row.price)}</span>
                          <span className={dirClass(dirOf(item.row.pct))}>{fmtDirPct(item.row.pct)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="ce-sm-col ce-sm-sector-col">
            <div className="ce-pillars-head">
              <span>Sector Turnover Balance</span>
              <span className="muted small">Adv vs Dec ₹ Cr</span>
            </div>
            {footprint.sectorFlow.length === 0 ? (
              <div className="ce-empty-note">Waiting for sector turnover quotes…</div>
            ) : (
              <div className="ce-sm-sec-list">
                {footprint.sectorFlow.map((s) => {
                  const isPos = s.netTurnoverCr >= 0;
                  return (
                    <div key={s.sector} className="ce-sm-sec-row">
                      <div className="ce-sm-sec-meta">
                        <strong>{s.sector}</strong>
                        <span className={`num small ${isPos ? "up" : "down"}`}>
                          {isPos ? "+" : "−"}₹{fmtNum(Math.abs(s.netTurnoverCr), 0)} Cr
                        </span>
                      </div>
                      <div className="ce-bar-track" aria-hidden="true">
                        <span
                          className="ce-bar-fill"
                          style={{
                            width: `${Math.min(100, Math.max(4, s.shareUpPct))}%`,
                            background: isPos ? "var(--up)" : "var(--down)",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "fiidii" && (
        <div className="ce-sm-fiidii">
          {institutional.loading ? (
            <div className="ce-empty-note">Loading official NSE FII/DII snapshot…</div>
          ) : !hasFiiDii && !hasDeals ? (
            <div className="ce-empty-note">
              <strong>Awaiting next NSE EOD institutional sync.</strong> Official FII/DII cash flows and bulk/block
              deals refresh automatically after market close via GitHub Actions. No placeholder or estimated numbers are
              shown. Use the <strong>Volume Footprint</strong> tab for live NIFTY 500 turnover flow right now.
            </div>
          ) : (
            <div className="ce-sm-fiidii-grid">
              {hasFiiDii && (
                <div className="ce-sm-col">
                  <div className="ce-pillars-head">
                    <span>Cash Segment (₹ Cr)</span>
                    <span className="muted small">
                      {institutional.data?.asOf ? `As of ${institutional.data.asOf}` : "NSE EOD"}
                      {institutional.data?.stale ? " · stale" : ""}
                    </span>
                  </div>
                  <div className="sc-table-wrap">
                    <table className="sc-table">
                      <thead>
                        <tr>
                          <th>Category</th>
                          <th className="num">Buy</th>
                          <th className="num">Sell</th>
                          <th className="num">Net</th>
                        </tr>
                      </thead>
                      <tbody>
                        {institutional.data!.fiiDii.map((r, idx) => {
                          const net = r.netValue ?? 0;
                          return (
                            <tr key={`${r.category}-${idx}`}>
                              <td><strong>{r.category}</strong></td>
                              <td className="num">{r.buyValue != null ? fmtCrore(r.buyValue) : "—"}</td>
                              <td className="num">{r.sellValue != null ? fmtCrore(r.sellValue) : "—"}</td>
                              <td className={`num ${dirClass(dirOf(net))}`}>
                                {r.netValue != null ? `${net >= 0 ? "+" : "−"}${fmtCrore(Math.abs(net))}` : "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {hasDeals && (
                <div className="ce-sm-col">
                  <div className="ce-pillars-head">
                    <span>Recent Bulk &amp; Block Deals</span>
                    <span className="muted small">NSE snapshot</span>
                  </div>
                  <ul className="ce-sm-list">
                    {institutional.data!.largeDeals.slice(0, 8).map((d, i) => (
                      <li key={`${d.symbol}-${i}`} className="ce-sm-deal-row">
                        <span className="ce-sm-sym">
                          <strong>
                            {d.symbol} <span className={`ce-side-pill ce-side-${d.side === "BUY" ? "buy" : "sell"}`}>{d.side || d.type}</span>
                          </strong>
                          <small className="muted">{d.client || d.type}</small>
                        </span>
                        <span className="ce-sm-val num">
                          <span>{d.price != null ? fmtCurrency(d.price) : "—"}</span>
                          <small className="muted">{d.qty != null ? `${fmtCompact(d.qty)} qty` : ""}</small>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === "fno" && (
        <div>
          {fno.loading ? (
            <div className="ce-empty-note">Loading F&amp;O Open Interest summary…</div>
          ) : fno.unavailable || !fno.data?.symbols ? (
            <div className="ce-empty-note">
              NIFTY &amp; BANKNIFTY Call/Put OI and Put-Call Ratio update after NSE market close.
            </div>
          ) : (
            <div className="ce-sm-fno-grid">
              {(["NIFTY", "BANKNIFTY"] as const).map((sym) => {
                const s = fno.data?.symbols?.[sym];
                if (!s) return null;
                const totalOi = (s.callOi ?? 0) + (s.putOi ?? 0);
                const putShare = totalOi > 0 ? ((s.putOi ?? 0) / totalOi) * 100 : 50;
                return (
                  <div key={sym} className="ce-pillar-row">
                    <div className="ce-pillar-meta">
                      <strong>{sym}</strong>
                      <span className="ce-pillar-raw num">PCR {s.pcr != null ? fmtNum(s.pcr, 2) : "—"}</span>
                    </div>
                    <div className="ce-bar-track" aria-hidden="true">
                      <span
                        className="ce-bar-fill"
                        style={{
                          width: `${putShare}%`,
                          background: (s.pcr ?? 1) >= 1 ? "var(--up)" : "var(--down)",
                        }}
                      />
                    </div>
                    <div className="ce-pillar-detail num">
                      Call OI {fmtCompact(s.callOi)} · Put OI {fmtCompact(s.putOi)}
                    </div>
                    {(s.topCallStrikes?.length || s.topPutStrikes?.length) ? (
                      <div className="ce-pillar-detail num">
                        CE walls: {s.topCallStrikes?.map((st) => fmtNum(st.strike, 0)).join(", ") || "—"} · PE walls:{" "}
                        {s.topPutStrikes?.map((st) => fmtNum(st.strike, 0)).join(", ") || "—"}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <p className="ce-sc-disclaimer">
        Educational flow monitor — volume footprint is derived from public session price/volume and does not identify
        specific buyers or sellers. FII/DII &amp; deals come verbatim from official NSE EOD feeds when available.
      </p>
    </section>
  );
});
