import { useEffect, useRef, useState } from "react";
import { useDialogFocus } from "../hooks/useMotion";
import { dirClass, dirOf, fmtCurrency, fmtDirCurrency, fmtDirPct, fmtNum, tickerOf } from "../lib/format";
import { computePortfolioExposure } from "../lib/portfolioExposure";
import {
  computeMaxDrawdown,
  computeSharpeRatio,
  evaluateEntry,
  exitAdvice,
  portfolioBeta,
  protectionStatus,
} from "../lib/quant";
import type {
  Analytics,
  HistStats,
  HistoryPoint,
  JournalEntry,
  PortfolioSummary,
  Quote,
  Signal,
  Stock,
} from "../types/market";
import { Stat, VerdictChip } from "./BrandPrimitives";

function JournalTable({ journal }: { journal: JournalEntry[] }) {
  const realized = journal.reduce((a, j) => a + (j.realized ?? 0), 0);
  const recent = [...journal].reverse().slice(0, 12);
  return (
    <section className="journal">
      <div className="holding-title">
        Paper trade journal{" "}
        <span className={`num ${dirClass(dirOf(realized))}`}>
          Realised {fmtDirCurrency(realized)} before costs
        </span>
      </div>
      {recent.length === 0 ? (
        <div className="muted small">No trades yet. Every paper add, paper reduce, and position change is recorded here.</div>
      ) : (
        <table className="tr-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Trade</th>
              <th className="col-num">Price</th>
              <th className="col-num">Result</th>
            </tr>
          </thead>
          <tbody>
            {recent.map((j) => (
              <tr key={j.t + j.symbol + j.side}>
                <td className="num">
                  {new Date(j.t).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false })}
                </td>
                <td>
                  {j.side === "buy" ? "Paper add" : "Paper reduce"} {fmtNum(j.qty)} {tickerOf(j.symbol)}
                </td>
                <td className="col-num">{fmtCurrency(j.price)}</td>
                <td className={`col-num ${j.realized === undefined ? "" : dirClass(dirOf(j.realized))}`}>
                  {j.realized === undefined ? "" : fmtDirCurrency(j.realized)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export interface PortfolioModalProps {
  summary: PortfolioSummary;
  history: HistoryPoint[];
  stocks: Stock[];
  quotes: Record<string, Quote>;
  analytics: Record<string, Analytics>;
  signals: Record<string, Signal | null>;
  journal: JournalEntry[];
  histStats: HistStats | null;
  onTrade: (symbol: string, side: "buy" | "sell", qty: number, price: number) => void;
  onExport: () => void;
  onImport: (text: string) => string;
  onClose: () => void;
  onOpen: (symbol: string) => void;
  inline?: boolean;
}

export function PortfolioModal({
  summary,
  history,
  stocks,
  quotes,
  analytics,
  signals,
  journal,
  histStats,
  onTrade,
  onExport,
  onImport,
  onClose,
  onOpen,
  inline = false,
}: PortfolioModalProps) {
  const modalRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(modalRef, !inline);

  const [symbolInput, setSymbolInput] = useState("");
  const [qtyInput, setQtyInput] = useState("");
  const [priceInput, setPriceInput] = useState("");
  const [error, setError] = useState("");
  const [importMsg, setImportMsg] = useState("");
  const [pendingBackup, setPendingBackup] = useState<{ name: string; text: string } | null>(null);
  const [notify, setNotify] = useState<string>(typeof Notification === "undefined" ? "unsupported" : Notification.permission);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const sharpe = histStats?.sharpe ?? computeSharpeRatio(history);
  const mdd = histStats ? histStats.mdd : computeMaxDrawdown(history);
  const beta = portfolioBeta(summary.rows, analytics);

  const addHolding = () => {
    const raw = symbolInput.trim().toUpperCase().replace(/\.NS$/, "");
    const stock = stocks.find((st) => tickerOf(st.symbol) === raw);
    const qty = Number(qtyInput);
    const avg = Number(priceInput);
    if (!stock) return setError("Pick a symbol from the list, or request it first with the quote lookup.");
    if (!(qty > 0) || !Number.isFinite(qty)) return setError("Quantity must be greater than zero.");
    if (!(avg > 0) || !Number.isFinite(avg)) return setError("Average price must be greater than zero.");
    setError("");
    onTrade(stock.symbol, "buy", qty, avg);
    setSymbolInput("");
    setQtyInput("");
    setPriceInput("");
  };

  const pnlTone = dirClass(dirOf(summary.pnl));
  const dayTone = dirClass(dirOf(summary.dayPnl));

  const content = (
      <div
        ref={modalRef}
        tabIndex={-1}
        className={inline ? "panel" : "modal"}
        onClick={inline ? undefined : (e) => e.stopPropagation()}
        role={inline ? undefined : "dialog"}
        aria-modal={inline ? undefined : "true"}
        aria-labelledby="portfolio-modal-title"
      >
        <div className="modal-head">
          <div>
            {inline ? (
              <h1 id="portfolio-modal-title">
                Portfolio risk manager <span className="paper-tag">SIMULATED PAPER PORTFOLIO</span>
              </h1>
            ) : (
              <h2 id="portfolio-modal-title">
                Portfolio risk manager <span className="paper-tag">SIMULATED PAPER PORTFOLIO</span>
              </h2>
            )}
            <div className="muted small">Live profit and loss, trailing stops and risk diagnostics. No order is ever sent to a broker.</div>
          </div>
          {!inline && (
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              ✕
            </button>
          )}
        </div>

        <div className="tiles">
          <div className="mtile">
            <span className="mtile-label">Total invested</span>
            <span className="mtile-value">{fmtCurrency(summary.invested)}</span>
          </div>
          <div className="mtile">
            <span className="mtile-label">Current value</span>
            <span className="mtile-value">{fmtCurrency(summary.value)}</span>
          </div>
          <div className="mtile">
            <span className="mtile-label">Live profit and loss</span>
            <span className={`mtile-value ${pnlTone}`}>
              {fmtDirCurrency(summary.pnl)} ({fmtDirPct(summary.pnlPct)})
            </span>
          </div>
          <div className="mtile">
            <span className="mtile-label">Today</span>
            <span className={`mtile-value ${dayTone}`}>
              {fmtDirCurrency(summary.dayPnl)}
            </span>
          </div>
          <div className="mtile">
            <span className="mtile-label">Sharpe ratio (est.)</span>
            <span className="mtile-value">{sharpe === null ? "Needs 5+ days" : fmtNum(sharpe, 2)}</span>
            {histStats && <span className="mtile-sub">last {fmtNum(histStats.days)} sessions, today's quantities</span>}
          </div>
          <div className="mtile">
            <span className="mtile-label">Maximum drawdown</span>
            <span className={`mtile-value ${mdd !== null && mdd < 0 ? "txt-down" : ""}`}>
              {mdd === null ? "Needs 2+ days" : fmtDirPct(mdd)}
            </span>
            {histStats && (
              <span className="mtile-sub">
                same window{histStats.covered < histStats.total ? `, ${fmtNum(histStats.covered)} of ${fmtNum(histStats.total)} holdings` : ""}
              </span>
            )}
          </div>
          <div className="mtile">
            <span className="mtile-label">Beta vs Nifty 50</span>
            <span className="mtile-value">{beta === null ? "—" : fmtNum(beta, 2)}</span>
          </div>
          {histStats && histStats.sortino !== null && (
            <div className="mtile">
              <span className="mtile-label">Sortino ratio</span>
              <span className="mtile-value">{fmtNum(histStats.sortino, 2)}</span>
              <span className="mtile-sub">penalises only the downside</span>
            </div>
          )}
          {histStats && histStats.vol !== null && (
            <div className="mtile">
              <span className="mtile-label">Volatility (yearly)</span>
              <span className="mtile-value">{fmtNum(histStats.vol, 1)}%</span>
            </div>
          )}
          {histStats && histStats.var95 !== null && histStats.cvar95 !== null && (
            <div className="mtile">
              <span className="mtile-label">1-day loss, bad day (95%)</span>
              <span className="mtile-value txt-down">{fmtCurrency(histStats.var95)}</span>
              <span className="mtile-sub">worst 5% of days average {fmtCurrency(histStats.cvar95)}</span>
            </div>
          )}
          {histStats && histStats.calmar !== null && (
            <div className="mtile">
              <span className="mtile-label">Calmar ratio</span>
              <span className="mtile-value">{fmtNum(histStats.calmar, 2)}</span>
              <span className="mtile-sub">yearly return per unit of drawdown</span>
            </div>
          )}
        </div>

        <div className="add-row">
          <input
            list="symbol-list"
            placeholder="Symbol (e.g. RELIANCE)"
            aria-label="Stock symbol"
            value={symbolInput}
            onChange={(e) => setSymbolInput(e.target.value)}
          />
          <datalist id="symbol-list">
            {stocks.map((st) => (
              <option key={st.symbol} value={tickerOf(st.symbol)}>
                {st.name}
              </option>
            ))}
          </datalist>
          <input
            type="number"
            min="0"
            placeholder="Quantity"
            aria-label="Quantity"
            value={qtyInput}
            onChange={(e) => setQtyInput(e.target.value)}
          />
          <input
            type="number"
            min="0"
            step="0.05"
            placeholder="Average price ₹"
            aria-label="Average price in rupees"
            value={priceInput}
            onChange={(e) => setPriceInput(e.target.value)}
          />
          <button className="btn btn-accent" onClick={addHolding}>
            Add position
          </button>
        </div>
        {error && (
          <div className="form-error" role="alert">
            <span className="status-icon" aria-hidden="true">⊗</span>
            <span>Error: {error}</span>
          </div>
        )}

        {summary.rows.length === 0 ? (
          <div className="empty">No positions yet. Add one above to see live profit and loss, trailing stops and exit guidance.</div>
        ) : (
          <>
          {(() => {
            const exp = computePortfolioExposure(summary.rows, summary.value);
            return (
              <section className="pf-exposure" aria-label="Portfolio sector exposure and concentration">
                <div className="pf-exp-head">
                  <strong>Sector Exposure &amp; Concentration</strong>
                  <span className="muted small num">
                    {exp.diversificationLabel} · Top holding {exp.topStockSymbol ? tickerOf(exp.topStockSymbol) : "—"} (
                    {exp.topStockWeightPct.toFixed(1)}%) · Top 3: {exp.top3WeightPct.toFixed(1)}%
                  </span>
                </div>
                <div className="pf-exp-bars">
                  {exp.sectors.slice(0, 6).map((s) => (
                    <div key={s.sector} className="pf-exp-row">
                      <span className="pf-exp-sec">{s.sector} ({s.count})</span>
                      <div className="pf-exp-track">
                        <div className="pf-exp-fill" style={{ width: `${Math.min(100, s.weightPct)}%` }} />
                      </div>
                      <span className="pf-exp-pct num">{s.weightPct.toFixed(1)}%</span>
                    </div>
                  ))}
                </div>
              </section>
            );
          })()}
          <div className="holds">
            {summary.rows.map((r) => {
              const sig = signals[r.holding.symbol] ?? null;
              const entry = evaluateEntry(r.holding.avgPrice, analytics[r.holding.symbol], quotes[r.holding.symbol]);
              const exit = exitAdvice(r, sig);
              return (
                <article key={r.holding.symbol} className={`hold ${r.stopHit ? "hold-stop" : ""}`}>
                  <header className="hold-head">
                    <button className="hold-id" onClick={() => onOpen(r.holding.symbol)}>
                      <span className="hold-sym">{tickerOf(r.holding.symbol)}</span>
                      <span className="muted small">{r.stock?.name}</span>
                    </button>
                    {sig && <VerdictChip verdict={sig.verdict} full />}
                    <span className={`hold-pnl ${dirClass(dirOf(r.pnl))}`}>
                      {fmtDirCurrency(r.pnl)}
                      <small>{fmtDirPct(r.pnlPct)}</small>
                    </span>
                    <button
                      className="icon-btn"
                      onClick={() => onTrade(r.holding.symbol, "sell", r.holding.qty, r.ltp)}
                      aria-label={`Close ${r.holding.symbol} at the last price`}
                      title="Close the position at the last price"
                    >
                      ✕
                    </button>
                  </header>
                  <div className="stats">
                    <Stat label="Quantity" value={fmtNum(r.holding.qty)} />
                    <Stat label="Average price" value={fmtCurrency(r.holding.avgPrice)} />
                    <Stat label="Last price" value={fmtCurrency(r.ltp)} />
                    <Stat label="Peak since entry" value={fmtCurrency(Math.max(r.holding.peak, r.ltp))} />
                    <Stat label="Trailing stop (3.5%)" value={fmtCurrency(r.stopPrice)} tone={r.stopHit ? "down" : undefined} />
                  </div>
                  <ul className="advice">
                    <li className={`adv-${entry.tone}`}>{entry.text}</li>
                    <li className="adv-ok">{protectionStatus(r)}</li>
                    <li className={`adv-${exit.tone}`}>{exit.text}</li>
                  </ul>
                </article>
              );
            })}
          </div>
          </>
        )}
        <JournalTable journal={journal} />

        <div className="backup-row">
          <button className="btn btn-ghost" onClick={onExport}>
            Export backup
          </button>
          <label className="btn btn-ghost">
            Import backup
            <input
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                file.text().then(
                  (t) => {
                    setImportMsg("");
                    setPendingBackup({ name: file.name, text: t });
                  },
                  () => setImportMsg("Could not read that file.")
                );
              }}
            />
          </label>
          {notify !== "unsupported" && notify !== "granted" && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                void Notification.requestPermission().then((p) => setNotify(p));
              }}
            >
              Enable stop alerts
            </button>
          )}
          {notify === "granted" && <span className="muted small">Stop alerts on (while this page is open)</span>}
          {importMsg && <span className="muted small">{importMsg}</span>}
        </div>
        {pendingBackup && (
          <div className="confirm-bar" role="region" aria-label="Confirm portfolio backup import">
            <span>
              Replace your current holdings, journal, and watchlist with <strong>{pendingBackup.name}</strong>?
            </span>
            <div className="confirm-actions">
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => {
                  setImportMsg(onImport(pendingBackup.text));
                  setPendingBackup(null);
                }}
              >
                Confirm import
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setPendingBackup(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        <p className="fineprint">
          Sharpe and drawdown replay your current holdings over the last sessions of real closes (or, without history, use end-of-day
          snapshots stored in this browser; 6.5% risk-free rate, 252 days). Positions are stored only in this browser: export a backup
          now and then. Beta uses each stock's daily returns against the Nifty 50 over about six months. Positions never leave your device.
          These are rule-based readings, not investment advice.
        </p>
      </div>
  );

  if (inline) return content;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      {content}
    </div>
  );
}
