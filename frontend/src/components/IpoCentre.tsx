import { memo, useEffect, useMemo, useState } from "react";
import { fmtCurrency, fmtNum } from "../lib/format";
import {
  FEATURE_GMP,
  formatRelativeBiddingChip,
  minInvestment,
  OfficialLinksIpoProvider,
  SampleIpoProvider,
  type IpoItem,
  type IpoProviderResult,
  type IpoSegment,
  type IpoStatus,
} from "../lib/ipoProvider";
import { ExternalLink } from "./Button";

const STATUS_TABS: Array<{ id: IpoStatus; label: string }> = [
  { id: "current", label: "Current" },
  { id: "upcoming", label: "Upcoming" },
  { id: "expected", label: "Expected" },
  { id: "listed", label: "Recently listed" },
];

export const IpoCentre = memo(function IpoCentre() {
  const [useSample, setUseSample] = useState(false);
  const [result, setResult] = useState<IpoProviderResult | null>(null);
  const [tab, setTab] = useState<IpoStatus>("current");
  const [segment, setSegment] = useState<"All" | IpoSegment>("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const provider = useSample ? new SampleIpoProvider() : new OfficialLinksIpoProvider();
    provider.load().then((res) => {
      if (alive) {
        setResult(res);
        setSelectedId(null);
      }
    });
    return () => {
      alive = false;
    };
  }, [useSample]);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const counts = useMemo(() => {
    const c: Record<IpoStatus, number> = { current: 0, upcoming: 0, expected: 0, listed: 0 };
    for (const item of result?.items ?? []) {
      c[item.status] += 1;
    }
    return c;
  }, [result]);

  const filtered = useMemo(() => {
    return (result?.items ?? []).filter(
      (item) => item.status === tab && (segment === "All" || item.segment === segment),
    );
  }, [result, tab, segment]);

  const selectedItem: IpoItem | null = useMemo(
    () => (selectedId ? (result?.items ?? []).find((x) => x.id === selectedId) ?? null : null),
    [result, selectedId],
  );

  return (
    <div className="ipo-wrap">
      <header className="ws-head">
        <div>
          <span className="section-eyebrow">PRIMARY MARKETS</span>
          <h1 className="ws-title">IPO Centre</h1>
          <p className="ws-sub">
            The primary-market schedule, lot sizes and official exchange and registrar allotment links. Informational only.
          </p>
        </div>
        <div className="ipo-head-actions">
          <button
            type="button"
            className={`btn ${useSample ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setUseSample((v) => !v)}
          >
            {useSample ? "Exit sample preview" : "Preview sample layout"}
          </button>
        </div>
      </header>

      {result?.isSample && (
        <div className="ipo-watermark" role="status">
          <strong>SAMPLE PREVIEW DATA</strong> — Illustrative placeholder entries for layout testing only. Do not use for
          actual IPO dates, prices, or allotment decisions.
        </div>
      )}

      <div className="ipo-bar">
        <div className="sc-board-tabs" role="tablist" aria-label="IPO status tabs">
          {STATUS_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`sc-board-tab${tab === t.id ? " sc-board-tab-on" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label} ({counts[t.id]})
            </button>
          ))}
        </div>

        <div className="seg seg-small" role="group" aria-label="IPO segment filter">
          {(["All", "Mainboard", "SME"] as const).map((seg) => (
            <button
              key={seg}
              type="button"
              className={segment === seg ? "seg-on" : ""}
              aria-pressed={segment === seg}
              onClick={() => setSegment(seg)}
            >
              {seg}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="panel">
          <h2 className="panel-title">No live IPO feed connected</h2>
          <p className="muted">
            Caveat Emptor does not scrape or redistribute unofficial IPO feeds. Use the official NSE, BSE, SEBI, and
            registrar links below for verified schedules and allotment status.
          </p>
        </div>
      ) : (
        <div className="sc-table-wrap">
          <table className="sc-table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Segment</th>
                <th>Bidding dates</th>
                <th className="num">Price band</th>
                <th className="num">Min investment</th>
                <th className="num">Issue size</th>
                <th className="num">Subscription</th>
                {FEATURE_GMP && <th className="num">GMP</th>}
                <th>Allotment</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const chip = formatRelativeBiddingChip(item.openDate, item.closeDate, todayIso, item.status);
                const minInv = minInvestment(item);
                return (
                  <tr
                    key={item.id}
                    className={selectedItem?.id === item.id ? "sc-tr-active" : undefined}
                    onClick={() => setSelectedId((cur) => (cur === item.id ? null : item.id))}
                  >
                    <td>
                      <button
                        type="button"
                        className="sc-sym-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId((cur) => (cur === item.id ? null : item.id));
                        }}
                      >
                        {item.company}
                      </button>
                      <span className="sc-co-name">{item.sector}</span>
                    </td>
                    <td>
                      <span className={`ipo-seg-pill ${item.segment === "SME" ? "ipo-seg-sme" : "ipo-seg-main"}`}>
                        {item.segment}
                      </span>
                    </td>
                    <td>
                      <span>
                        {item.openDate && item.closeDate ? `${item.openDate} → ${item.closeDate}` : "TBA"}
                      </span>
                      <span className="ipo-rel-chip">{chip}</span>
                    </td>
                    <td className="num">
                      {item.priceBandLow != null && item.priceBandHigh != null
                        ? `${fmtCurrency(item.priceBandLow)} – ${fmtCurrency(item.priceBandHigh)}`
                        : "TBA"}
                    </td>
                    <td className="num">{minInv != null ? fmtCurrency(minInv) : "—"}</td>
                    <td className="num">{item.issueSizeCr != null ? `₹${fmtNum(item.issueSizeCr, 0)} Cr` : "—"}</td>
                    <td className="num">{item.subscriptionX != null ? `${item.subscriptionX.toFixed(2)}×` : "—"}</td>
                    {FEATURE_GMP && (
                      <td className="num">{item.gmp != null ? fmtCurrency(item.gmp) : "—"}</td>
                    )}
                    <td onClick={(e) => e.stopPropagation()}>
                      {item.registrarUrl ? (
                        <ExternalLink href={item.registrarUrl}>{item.registrarName || "Registrar"}</ExternalLink>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedItem && (
        <article className="panel ipo-detail" aria-label={`${selectedItem.company} details`}>
          <div className="ov-panel-head">
            <div>
              <h2 className="panel-title" style={{ margin: 0 }}>{selectedItem.company}</h2>
              <p className="muted small" style={{ margin: "4px 0 0" }}>
                {selectedItem.segment} · {selectedItem.sector}
              </p>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => setSelectedId(null)}>
              Close
            </button>
          </div>
          <p className="hm-guide-copy" style={{ marginTop: 10 }}>{selectedItem.summary}</p>
          <div className="ipo-detail-links">
            {selectedItem.exchangeUrl && (
              <ExternalLink href={selectedItem.exchangeUrl}>View on Exchange</ExternalLink>
            )}
            {selectedItem.registrarUrl && (
              <ExternalLink href={selectedItem.registrarUrl}>
                Check allotment ({selectedItem.registrarName || "Registrar"})
              </ExternalLink>
            )}
          </div>
        </article>
      )}

      <section className="hm-section" aria-label="Official primary market portals">
        <div className="hm-guide-grid">
          <div className="hm-guide-card">
            <h2>Official Exchange &amp; Registrar Portals</h2>
            <ul className="ipo-links-list">
              {(result?.officialLinks ?? []).map((link) => (
                <li key={link.url}>
                  <ExternalLink href={link.url}>{link.label}</ExternalLink>
                  <span className="muted small">{link.note}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="hm-guide-card">
            <h2>Primary Market FAQ</h2>
            <div className="hm-faq-list">
              <details>
                <summary>Where do IPO schedules and allotment results come from?</summary>
                <p>
                  Official issue schedules, price bands, and prospectuses are published by NSE, BSE, and SEBI. Allotment
                  status is published by the issue&apos;s designated registrar (such as KFintech or MUFG Intime).
                </p>
              </details>
              <details>
                <summary>Why is Grey Market Premium (GMP) hidden by default?</summary>
                <p>
                  Grey market quotes are unregulated and unverified. Caveat Emptor keeps GMP disabled by default so users
                  are not shown unreliable unofficial estimates.
                </p>
              </details>
              <details>
                <summary>Does Caveat Emptor provide IPO ratings or recommendations?</summary>
                <p>
                  No. Caveat Emptor is not registered with SEBI as an investment adviser or research analyst and never
                  publishes subscription recommendations.
                </p>
              </details>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
});
