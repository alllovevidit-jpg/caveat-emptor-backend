export type Outlook = "Bullish" | "Neutral" | "Bearish";

export interface Stock {
  symbol: string;
  name: string;
  sector: string;
  subSector?: string;
  latest_close: number;
  pct_change: number;
  trajectory_outlook: Outlook;
  sentiment_score: number;
  custom?: boolean;
}

export interface Quote {
  key: string;
  ltp: number;
  prevClose: number;
  change: number;
  changePct: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  ts: number;
  y52h?: number;
  y52l?: number;
  c30?: number;
  source?: string;
  exchange?: string;
  timestampEstimated: boolean;
  dailyClose?: boolean;
  freshnessStatus?: string;
  exchangeTimestamp?: number | null;
  receivedAt?: number;
  quoteAgeMs?: number | null;
}

export interface WireTick {
  s: string;
  ltp: number;
  pc: number;
  ch: number;
  chp: number;
  o: number;
  h: number;
  l: number;
  v: number;
  t: number;
  y52h?: number;
  y52l?: number;
  c30?: number;
  te?: boolean;
  dc?: boolean;
  src?: string;
  ex?: string;
  freshness_status?: string;
  exchange_timestamp?: number | null;
  received_at?: number;
  quote_age_ms?: number | null;
  seq?: number;
}

export interface AnaWire {
  r: number | null;
  s20: number | null;
  s50: number | null;
  atr: number | null;
  b: number | null;
  h: number | null;
  l: number | null;
  r30: number | null;
  mh?: number | null;
  pb?: number | null;
  v?: number | null;
  r6?: number | null;
  ch?: number | null;
  hist: [number, number][];
}

export interface Analytics {
  rsi: number | null;
  sma20: number | null;
  sma50: number | null;
  atr: number | null;
  beta: number | null;
  hi52: number | null;
  lo52: number | null;
  ret30: number | null;
  macdHist: number | null;
  pctB: number | null;
  vol: number | null;
  ret6: number | null;
  chandelier: number | null;
  avgVol20?: number | null;
  hist: [number, number][];
  ohlcHist?: [number, number, number, number, number, number][];
}

export interface Holding {
  symbol: string;
  qty: number;
  avgPrice: number;
  peak: number;
}

export interface HistoryPoint {
  d: string;
  v: number;
  i: number;
}

export interface MarketSessionInfo {
  isOpen: boolean;
  phase: string;
  isTradingDay: boolean;
  sessionDate: string;
  holidayName: string | null;
  specialSession: string | null;
  nextOpenEpoch: number | null;
  secondsUntilOpen: number | null;
  secondsUntilClose: number | null;
}

export interface EodMeta {
  asOf: string;
  asOfTimeIst: string;
  source: string;
  generatedAt: string;
}

export interface DataHealthProvider {
  state: "ok" | "degraded" | "blocked";
  last_success_time: number | null;
  last_error_code: string | number | null;
  request_counts: { total: number; failed: number };
  symbols_covered: number;
}

export interface DataHealthResponse {
  providers: Record<string, DataHealthProvider>;
  market_open: boolean;
  symbols_with_data: number;
  symbols_with_analytics: number;
}

export interface FeedState {
  source: string;
  label: string;
  detail: string;
  note: string;
  delayed: boolean;
  freshness: "live" | "delayed" | "stale" | "closed" | "unavailable";
  updatedAt: number;
  lastQuoteAt: number;
  lastPollAttemptAt: number;
  lastPollSuccessAt: number;
  lastPollError: string;
  pollFailing: boolean;
  marketOpen: boolean;
  marketPhase: string;
  session: MarketSessionInfo | null;
  stale: boolean;
  missing: string[];
  receivedAt: number;
  pollIntervalSeconds: number;
  analyticsRefreshSeconds: number;
  analyticsUpdatedAt: number;
  estimatedTimestampCount: number;
  dailyCloseCount: number;
  universeSource: string;
  universeUpdatedAt: number;
  universeCount: number;
  eodMeta?: EodMeta | null;
}

export interface CustomStock {
  symbol: string;
  name: string;
}

export interface JournalEntry {
  t: number;
  symbol: string;
  side: "buy" | "sell";
  qty: number;
  price: number;
  realized?: number;
}

export type ConnStatus = "connecting" | "live" | "offline";
export type SortKey = "default" | "gainers" | "losers" | "score" | "turnover" | "price" | "name";
export type ViewMode = "board" | "list" | "heatmap";
export type SignalFilter = "all" | "watch" | "growth" | "sell";
export type WorkspaceView = "overview" | "markets" | "movers" | "heatmap" | "workbench" | "screener" | "portfolio" | "research" | "about" | "ipo" | "news" | "health";
export type ThemeMode = "dark" | "light";

export type Verdict = "STRONG BUY" | "ACCUMULATE" | "HOLD" | "SELL / BOOK PROFIT";

export interface Signal {
  score: number;
  verdict: Verdict;
  rsi: number | null;
  stop: number;
  stopBasis: string;
  catalysts: string[];
  atr: number | null;
  target: number;
  conviction: string;
  partial: boolean;
}

export interface Row {
  stock: Stock;
  quote: Quote | undefined;
  price: number;
  pct: number;
  signal: Signal | null;
}

export interface Group {
  name: string | null;
  rows: Row[];
  avg: number | null;
}

export interface LookupResult {
  key: string;
  name: string;
  tick: WireTick;
  analytics: AnaWire | null;
}

export interface PortfolioRow {
  holding: Holding;
  stock: Stock | undefined;
  ltp: number;
  prevClose: number;
  invested: number;
  value: number;
  pnl: number;
  pnlPct: number;
  stopPrice: number;
  stopHit: boolean;
  hasLive: boolean;
}

export interface PortfolioSummary {
  rows: PortfolioRow[];
  invested: number;
  value: number;
  pnl: number;
  pnlPct: number;
  dayPnl: number;
  hasLive: boolean;
}

export interface HistStats {
  sharpe: number | null;
  sortino: number | null;
  calmar: number | null;
  vol: number | null;
  var95: number | null;
  cvar95: number | null;
  mdd: number | null;
  days: number;
  ret: number | null;
  covered: number;
  total: number;
}

export interface BtBucket {
  n: number;
  mean: number | null;
  median: number | null;
  hit: number | null;
  excess: number | null;
  se: number | null;
  days: number;
  significant: boolean;
}

export interface Backtest {
  generated_at: string;
  stocks: number;
  observations: number;
  horizons: number[];
  baseline: Record<string, { n: number; mean: number | null; hit: number | null }>;
  buckets: Record<string, Record<string, BtBucket>>;
  execution_model?: string;
  trades: {
    n: number;
    win_rate?: number;
    avg_net_return?: number;
    total_return_pct?: number;
    max_drawdown_pct?: number;
    risk_reward?: number | null;
    stopped_pct?: number;
    target_pct?: number;
    timed_out_pct?: number;
    cost_pct?: number;
  };
  verdict_text: string;
  caveats: string[];
}

export type Evidence = "pending" | "edge" | "none" | "negative";

export interface NewsItem {
  title: string;
  source: string;
  url: string;
  ts: number | null;
}

export interface Sizing {
  qty: number;
  stopGap: number;
  costPer: number;
  bufferPer: number;
  perShare: number;
  maxLoss: number;
  capped: boolean;
  warnings: string[];
}
