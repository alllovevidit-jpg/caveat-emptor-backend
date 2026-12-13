import { dirClass, dirOf, fmtDirPct, fmtNum, fmtPct } from "../lib/format";
import { COST_NOTE, evidenceOf } from "../lib/quant";
import type { Backtest } from "../types/market";

export function TrackRecordPanel({ data, error }: { data: Backtest | null; error: string }) {
  const rows = ["STRONG BUY", "ACCUMULATE", "HOLD", "SELL / BOOK PROFIT"];
  return (
    <section className="panel reveal" id="signal-track-record">
      <h2 className="panel-title">Signal track record</h2>
      {!data && <p className="muted small">{error || "Loading..."} The backtest needs the price history to finish loading first.</p>}
      {data && (
        <>
          <p className={`tr-verdict tr-${evidenceOf(data)}`}>{data.verdict_text}</p>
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
                const b = data.buckets[v]?.["10"];
                if (!b || b.n === 0) return null;
                return (
                  <tr key={v}>
                    <td>{v === "SELL / BOOK PROFIT" ? "SELL" : v}</td>
                    <td className={`col-num ${b.mean === null ? "" : dirClass(dirOf(b.mean))}`}>{b.mean === null ? "n/a" : fmtDirPct(b.mean)}</td>
                    <td className={`col-num ${b.excess === null ? "" : dirClass(dirOf(b.excess))}`}>
                      {b.excess === null ? "n/a" : fmtDirPct(b.excess)}
                      {b.significant ? " ✓" : ""}
                    </td>
                    <td className="col-num">{b.hit === null ? "n/a" : `${fmtNum(b.hit, 0)}%`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data.trades.n > 0 && (
            <p className="muted small num">
              Simulated buy trades (5% stop, 8% target, 20 days max, {COST_NOTE}): {fmtNum(data.trades.n)} trades, average{" "}
              {fmtPct(data.trades.avg_net_return ?? 0)}, {fmtNum(data.trades.win_rate ?? 0, 0)}% won,{" "}
              {fmtNum(data.trades.stopped_pct ?? 0, 0)}% hit the stop.
            </p>
          )}
          <p className="muted small num">
            ✓ means the gap versus the market is more than 2 standard errors from zero. Tested on {fmtNum(data.stocks)} stocks,{" "}
            {fmtNum(data.observations)} stock-days. {data.caveats.join(" ")}
          </p>
        </>
      )}
    </section>
  );
}
