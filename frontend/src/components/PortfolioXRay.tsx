import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_VIRTUAL_CASH_INR,
  estimateIndianCharges,
  getIndianTaxBucket,
  type ProductType,
} from "../lib/indianPaperCosts";
import {
  PAPER_AUTH_EVENT,
  getActivePaperUser,
  getProviderLabel,
  signOutPaperUser,
  type PaperUser,
} from "../lib/paperAuth";
import { fmtCurrency, fmtINR, tickerOf } from "../lib/format";
import { PaperAuthModal } from "./PaperAuthModal";
import "./portfolio-xray.css";

export interface CostReceiptProps {
  side: "buy" | "sell";
  qty: number;
  price: number;
}

/**
 * Live Indian Statutory Pre-Trade Cost Breakdown Receipt (Foursight-inspired).
 * Works cleanly on both desktop and mobile viewports.
 */
export function IndianCostReceipt({ side, qty, price }: CostReceiptProps) {
  const [product, setProduct] = useState<ProductType>("CNC");
  const est = useMemo(
    () => estimateIndianCharges(side, qty, price, product),
    [side, qty, price, product],
  );

  return (
    <div className="pfv2-receipt" role="region" aria-label="Estimated Indian statutory charges">
      <div className="pfv2-head">
        <span className="pfv2-kicker">Indian Cost Receipt · {product === "CNC" ? "Delivery" : "Intraday"}</span>
        <div className="pfv2-toggle" role="group" aria-label="Product type">
          <button
            type="button"
            className={product === "CNC" ? "is-on" : ""}
            aria-pressed={product === "CNC"}
            onClick={() => setProduct("CNC")}
          >
            CNC
          </button>
          <button
            type="button"
            className={product === "MIS" ? "is-on" : ""}
            aria-pressed={product === "MIS"}
            onClick={() => setProduct("MIS")}
          >
            MIS
          </button>
        </div>
      </div>

      <div className="pfv2-grid">
        <div className="pfv2-line">
          <span>Turnover</span>
          <b>{est.turnover > 0 ? fmtINR(est.turnover) : "—"}</b>
        </div>
        <div className="pfv2-line">
          <span>Brokerage</span>
          <b>{est.turnover > 0 ? fmtINR(est.brokerage) : "₹0.00"}</b>
        </div>
        <div className="pfv2-line">
          <span>STT</span>
          <b>{est.turnover > 0 ? fmtINR(est.stt) : "₹0.00"}</b>
        </div>
        <div className="pfv2-line">
          <span>NSE Tx + SEBI</span>
          <b>{est.turnover > 0 ? fmtINR(est.exchangeFee + est.sebiFee) : "₹0.00"}</b>
        </div>
        <div className="pfv2-line">
          <span>GST (18%)</span>
          <b>{est.turnover > 0 ? fmtINR(est.gst) : "₹0.00"}</b>
        </div>
        <div className="pfv2-line">
          <span>Stamp Duty</span>
          <b>{est.turnover > 0 ? fmtINR(est.stampDuty) : "₹0.00"}</b>
        </div>
      </div>

      <div className="pfv2-total">
        <span>
          Est. Charges: <strong>{fmtINR(est.totalCharges)}</strong>
        </span>
        <span>
          Breakeven: <strong>{est.turnover > 0 ? `${fmtCurrency(est.breakevenPrice)} (+${est.breakevenMovePct.toFixed(2)}%)` : "—"}</strong>
        </span>
      </div>
      <p className="pfv2-note">
        Discount-broker educational estimate (NSE equity). Verify exact contract-note charges with your broker.
      </p>
    </div>
  );
}

export interface XRayHolding {
  symbol: string;
  sector: string;
  marketValue: number;
  entryTsMs?: number;
}

export interface PortfolioHealthXRayProps {
  holdings: XRayHolding[];
  totalEquity: number;
  beta: number | null;
}

/**
 * Ghostfolio-style automated concentration/risk checks + Indian STCG/LTCG holding-period meter.
 */
export function PortfolioHealthXRay({ holdings, totalEquity, beta }: PortfolioHealthXRayProps) {
  const analysis = useMemo(() => {
    const flags: Array<{ kind: "warn" | "ok"; text: string }> = [];
    const safeTotal = Math.max(totalEquity, 1);

    if (holdings.length === 0) {
      flags.push({
        kind: "ok",
        text: `No open paper positions yet. Starting benchmark wallet: ${fmtINR(DEFAULT_VIRTUAL_CASH_INR)} virtual cash.`,
      });
      return { flags, taxRows: [] as Array<{ symbol: string; bucket: string; daysHeld: number; daysToLtcg: number; rateLabel: string; progressPct: number }> };
    }

    const sortedStocks = [...holdings].sort((a, b) => b.marketValue - a.marketValue);
    const top = sortedStocks[0];
    const topPct = (top.marketValue / safeTotal) * 100;
    if (topPct > 20) {
      flags.push({
        kind: "warn",
        text: `Single-stock concentration: ${tickerOf(top.symbol)} is ${topPct.toFixed(1)}% of portfolio (> 20% guideline).`,
      });
    } else {
      flags.push({
        kind: "ok",
        text: `Balanced stock sizing: largest position ${tickerOf(top.symbol)} is ${topPct.toFixed(1)}% of portfolio.`,
      });
    }

    const sectorMap = new Map<string, number>();
    for (const h of holdings) {
      const k = h.sector || "Other";
      sectorMap.set(k, (sectorMap.get(k) ?? 0) + h.marketValue);
    }
    const topSector = [...sectorMap.entries()].sort((a, b) => b[1] - a[1])[0];
    if (topSector) {
      const secPct = (topSector[1] / safeTotal) * 100;
      if (secPct > 35) {
        flags.push({
          kind: "warn",
          text: `Sector skew: ${topSector[0]} represents ${secPct.toFixed(1)}% of holdings (> 35% guideline).`,
        });
      } else {
        flags.push({
          kind: "ok",
          text: `Sector spread looks healthy — top group ${topSector[0]} is ${secPct.toFixed(1)}%.`,
        });
      }
    }

    if (beta != null && Number.isFinite(beta)) {
      if (beta > 1.25) {
        flags.push({
          kind: "warn",
          text: `High portfolio beta (${beta.toFixed(2)}× vs NIFTY 50) — expect wider drawdowns than the index.`,
        });
      } else {
        flags.push({
          kind: "ok",
          text: `Portfolio beta is ${beta.toFixed(2)}× vs NIFTY 50 (controlled volatility).`,
        });
      }
    }

    const taxRows = sortedStocks.slice(0, 6).map((h) => {
      const info = getIndianTaxBucket(h.entryTsMs ?? Date.now());
      return { symbol: tickerOf(h.symbol), ...info };
    });

    return { flags, taxRows };
  }, [holdings, totalEquity, beta]);

  return (
    <div className="pfv2-xray" role="region" aria-label="Portfolio Health X-Ray">
      <div className="pfv2-head">
        <h3 className="pfv2-xray-title">Portfolio X-Ray &amp; Tax Buckets</h3>
        <span className="pfv2-kicker">Ghostfolio-style Audit</span>
      </div>

      <div className="pfv2-flags">
        {analysis.flags.map((f, i) => (
          <div key={i} className={`pfv2-flag ${f.kind === "warn" ? "is-warn" : "is-ok"}`}>
            <span className="pfv2-flag-dot" aria-hidden="true" />
            <span>{f.text}</span>
          </div>
        ))}
      </div>

      {analysis.taxRows.length > 0 && (
        <>
          <span className="pfv2-kicker" style={{ marginTop: 4 }}>
            STCG / LTCG Holding-Period Meter (365d threshold)
          </span>
          <div className="pfv2-tax-list">
            {analysis.taxRows.map((r) => (
              <div key={r.symbol} className="pfv2-tax-row">
                <div className="pfv2-tax-top">
                  <b>{r.symbol}</b>
                  <span>
                    <span className={`pfv2-tax-badge${r.bucket === "LTCG" ? " is-ltcg" : ""}`}>
                      {r.bucket} · {r.rateLabel}
                    </span>
                  </span>
                </div>
                <div className="pfv2-tax-bar" aria-hidden="true">
                  <span style={{ width: `${Math.max(4, r.progressPct)}%` }} />
                </div>
                <span className="pfv2-note">
                  {r.bucket === "LTCG"
                    ? `${r.daysHeld} days held (long-term eligible)`
                    : `${r.daysHeld} days held · ${r.daysToLtcg} days to LTCG`}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Interactive Paper-Portfolio-only Account Bar & Obsidian-Gold Vault Login trigger.
 * Keeps the rest of Caveat Emptor completely zero-login.
 */
export function PortfolioAuthBanner() {
  const [user, setUser] = useState<PaperUser | null>(() => getActivePaperUser());
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const sync = () => setUser(getActivePaperUser());
    window.addEventListener(PAPER_AUTH_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PAPER_AUTH_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return (
    <>
      <div className="pfv2-auth-banner" role="region" aria-label="Paper Portfolio account">
        {user ? (
          <>
            <span>
              <strong>{user.displayName}</strong> · {getProviderLabel(user.provider)}
              {user.email ? ` (${user.email})` : ""} · Vault <code>{user.id.slice(0, 12)}</code>
            </span>
            <span className="pfv2-auth-actions">
              <button type="button" className="pfv2-auth-ghost" onClick={() => setOpen(true)}>
                Switch
              </button>
              <button
                type="button"
                className="pfv2-auth-ghost"
                onClick={() => {
                  signOutPaperUser();
                  setUser(null);
                }}
              >
                Sign out
              </button>
            </span>
          </>
        ) : (
          <>
            <span>
              <strong>Guest Mode (device-only)</strong> · Sign in with Google, Apple, GitHub, or Email to save your paper vault.
            </span>
            <span className="pfv2-auth-actions">
              <button type="button" className="pfv2-auth-btn" onClick={() => setOpen(true)}>
                Sign in to Vault
              </button>
            </span>
          </>
        )}
      </div>

      {open && (
        <PaperAuthModal
          onSuccess={(u) => {
            setUser(u);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
