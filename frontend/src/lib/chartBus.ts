import { IST_OFFSET, currentIstSessionStartEpoch } from "./format";

export interface ChartPoint {
  time: number;
  value: number;
}

const HISTORY_CAP = 4000;
export const tickHistory = new Map<string, ChartPoint[]>();
const chartListeners = new Map<string, Set<(p: ChartPoint) => void>>();

export function pushChartPoint(key: string, ts: number, value: number): void {
  const time = Math.floor(ts) + IST_OFFSET;
  let arr = tickHistory.get(key);
  if (!arr) {
    arr = [];
    tickHistory.set(key, arr);
  }
  const last = arr[arr.length - 1];
  if (last && time < last.time) return;
  if (last && time === last.time) {
    last.value = value;
  } else {
    arr.push({ time, value });
    if (arr.length > HISTORY_CAP) arr.splice(0, arr.length - HISTORY_CAP);
  }
  const point: ChartPoint = { time, value };
  chartListeners.get(key)?.forEach((fn) => fn(point));
}

export function subscribeChart(key: string, fn: (p: ChartPoint) => void): () => void {
  let set = chartListeners.get(key);
  if (!set) {
    set = new Set();
    chartListeners.set(key, set);
  }
  set.add(fn);
  return () => {
    set?.delete(fn);
  };
}

export function clearPriorSessionIntradayHistory(): void {
  const cutoff = currentIstSessionStartEpoch() + IST_OFFSET;
  for (const [key, pts] of tickHistory.entries()) {
    const kept = pts.filter((p) => p.time >= cutoff);
    if (kept.length === 0) tickHistory.delete(key);
    else if (kept.length !== pts.length) tickHistory.set(key, kept);
  }
}
