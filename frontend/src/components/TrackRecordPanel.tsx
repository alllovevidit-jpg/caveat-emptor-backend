import { dirClass, dirOf, fmtDirPct, fmtNum, fmtPct } from "../lib/format";
import { COST_NOTE, evidenceOf } from "../lib/quant";
import type { Backtest } from "../types/market";

export function TrackRecordPanel({ data, error }: { data: Backtest | null; error: string }) {
  const rows = ["STRONG BUY", "ACCUMULATE", "HOLD", "SELL / BOOK PROFIT"];
  const tradesN = data?.trades?.n ?? 0;
  const caveats = Array.isArray(data?.caveats) ? data.caveats : [];
  return (
    <section className="panel reveal" id="signal-track-record">
      <h2 className="panel-title">Signal track record</h2>
      {!data && (
        <p className="muted small">
          {error || "Evidence is temporarily unavailable."} The backtest needs the price history to finish loading first.
        </p>
      )}
      {data && (
        <>
          {data.verdict_text && <p className={`tr-verdict tr-${evidenceOf(data)}`}>{data.verdict_text}</p>}
          <table className="tr-table">
            <thead>
              <tr>
                <th>Signal</th>
                <th className="col-num" title="Average return 10 trading days later">
                  10d avg
                </th>
                <th className="col-num" title="Return minus the average stock on the same day">
                  vs market
                </th>
                <th className="col-num" title="Share of cases that were positive">
                  Up %
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => {
                const b = data.buckets?.[v]?.["10"];
                if (!b || !b.n) return null;
                return (
                  <tr key={v}>
                    <td>{v === "SELL / BOOK PROFIT" ? "SELL" : v}</td>
                    <td className={`col-num ${b.mean == null ? "" : dirClass(dirOf(b.mean))}`}>{b.mean == null ? "n/a" : fmtDirPct(b.mean)}</td>
                    <td className={`col-num ${b.excess == null ? "" : dirClass(dirOf(b.excess))}`}>
                      {b.excess == null ? "n/a" : fmtDirPct(b.excess)}
                      {b.significant ? " ✓" : ""}
                    </td>
                    <td className="col-num">{b.hit == null ? "n/a" : `${fmtNum(b.hit, 0)}%`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {tradesN > 0 && (
            <p className="muted small num">
              Simulated buy trades ({data.execution_model === "next_session_open" ? "T+1 open entry, " : ""}5% stop, 8% target,
              20 days max, {data.trades?.cost_pct != null ? `${fmtNum(data.trades.cost_pct, 2)}% Indian costs` : COST_NOTE}):{" "}
              {fmtNum(tradesN)} trades, average {fmtPct(data.trades?.avg_net_return ?? 0)},{" "}
              {fmtNum(data.trades?.win_rate ?? 0, 0)}% won, {fmtNum(data.trades?.stopped_pct ?? 0, 0)}% hit the stop
              {data.trades?.risk_reward != null ? `, R/R ${fmtNum(data.trades.risk_reward, 2)}x` : ""}
              {data.trades?.max_drawdown_pct != null
                ? ` · sequential un-sized drawdown ${fmtNum(data.trades.max_drawdown_pct, 1)}% (compounds all overlapping signals — not a single sized portfolio)`
                : ""}
              .
            </p>
          )}
          <p className="muted small num">
            ✓ means the gap versus the market is more than 2 standard errors from zero. Tested on {fmtNum(data.stocks ?? 0)} stocks,{" "}
            {fmtNum(data.observations ?? 0)} stock-days. {caveats.join(" ")}
          </p>
        </>
      )}
    </section>
  );
}
