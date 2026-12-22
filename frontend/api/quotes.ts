// Vercel Serverless Function: crumb-free Yahoo v8 chart quotes for indices & flagship NIFTY 50 stocks.
// Cached at the Vercel edge for 30s (stale-while-revalidate 60s) to avoid rate limits.

const INDEX_YAHOO_MAP: Record<string, string> = {
  NIFTY50: "^NSEI",
  BANKNIFTY: "^NSEBANK",
  SENSEX: "^BSESN",
  FINNIFTY: "^CNXFIN",
  MIDCPNIFTY: "^NSEMDCP50",
  NIFTYIT: "^CNXIT",
  INDIAVIX: "^INDIAVIX",
};

const COMMODITY_SYMBOLS = ["GC=F", "SI=F", "CL=F", "BZ=F", "NG=F", "HG=F", "INR=X"];

const DEFAULT_SYMBOLS = [
  "NIFTY50",
  "BANKNIFTY",
  "SENSEX",
  "FINNIFTY",
  "MIDCPNIFTY",
  "NIFTYIT",
  "INDIAVIX",
  "RELIANCE.NS",
  "TCS.NS",
  "HDFCBANK.NS",
  "ICICIBANK.NS",
  "INFY.NS",
  "SBIN.NS",
  "BHARTIARTL.NS",
  "ITC.NS",
  "LT.NS",
  "AXISBANK.NS",
  "KOTAKBANK.NS",
  "BAJFINANCE.NS",
  "HINDUNILVR.NS",
  "MARUTI.NS",
  "M&M.NS",
  "SUNPHARMA.NS",
  "TITAN.NS",
  "WIPRO.NS",
  "HCLTECH.NS",
  "NTPC.NS",
  "ONGC.NS",
  "POWERGRID.NS",
  "TATASTEEL.NS",
  "JSWSTEEL.NS",
  "ADANIENT.NS",
];

interface NormalizedQuote {
  key: string;
  ltp: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  change: number;
  changePct: number;
  volume: number;
  ts: number;
  source: "yahoo";
  delayed: true;
  exchange: string;
}

async function fetchYahooHost(host: string, yahooSym: string) {
  const url = `https://${host}/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=1d&range=2d`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  try {
    const resp = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "application/json",
      },
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchUsdInrFallback(): Promise<NormalizedQuote | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const resp = await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR", { signal: ctrl.signal });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { rates?: { INR?: number } };
    const rate = json?.rates?.INR;
    if (typeof rate !== "number" || rate <= 0) return null;
    return {
      key: "INR=X",
      ltp: rate,
      open: rate,
      high: rate,
      low: rate,
      prevClose: rate,
      change: 0,
      changePct: 0,
      volume: 0,
      ts: Math.floor(Date.now() / 1000),
      source: "yahoo",
      delayed: true,
      exchange: "FX",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOne(key: string): Promise<NormalizedQuote | null> {
  const yahooSym = INDEX_YAHOO_MAP[key] ?? (key.includes(".") || key.startsWith("^") ? key : `${key}.NS`);
  try {
    const data = ((await fetchYahooHost("query2.finance.yahoo.com", yahooSym)) ??
      (await fetchYahooHost("query1.finance.yahoo.com", yahooSym))) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            previousClose?: number;
            regularMarketDayHigh?: number;
            regularMarketDayLow?: number;
            regularMarketVolume?: number;
            regularMarketTime?: number;
            exchangeName?: string;
          };
          indicators?: {
            quote?: Array<{
              open?: Array<number | null>;
              high?: Array<number | null>;
              low?: Array<number | null>;
              close?: Array<number | null>;
              volume?: Array<number | null>;
            }>;
          };
        }>;
      };
    };
    if (!data) return key === "INR=X" ? await fetchUsdInrFallback() : null;
    const result = data.chart?.result?.[0];
    const meta = result?.meta;
    if (!meta || typeof meta.regularMarketPrice !== "number" || meta.regularMarketPrice <= 0) {
      return null;
    }
    const qArr = result?.indicators?.quote?.[0];
    const lastIdx = (qArr?.close?.length ?? 1) - 1;
    const ltp = meta.regularMarketPrice;
    const prevClose = Number(meta.previousClose ?? meta.chartPreviousClose ?? ltp);
    const open = Number(qArr?.open?.[lastIdx] ?? ltp);
    const high = Number(meta.regularMarketDayHigh ?? qArr?.high?.[lastIdx] ?? ltp);
    const low = Number(meta.regularMarketDayLow ?? qArr?.low?.[lastIdx] ?? ltp);
    const volume = Number(meta.regularMarketVolume ?? qArr?.volume?.[lastIdx] ?? 0);
    const change = ltp - prevClose;
    const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;
    const ts = Number(meta.regularMarketTime ?? Math.floor(Date.now() / 1000));

    return {
      key,
      ltp,
      open,
      high,
      low,
      prevClose,
      change,
      changePct,
      volume,
      ts,
      source: "yahoo",
      delayed: true,
      exchange: meta.exchangeName === "BSE" ? "BSE" : "NSE",
    };
  } catch {
    return key === "INR=X" ? await fetchUsdInrFallback() : null;
  }
}

const SAFE_SYMBOL_RE = /^[A-Z0-9^._=&-]{1,24}$/;

export default async function handler(
  req: { method?: string; query?: { symbols?: string | string[]; group?: string | string[] } },
  res: {
    setHeader: (name: string, value: string) => void;
    status: (code: number) => { json: (body: unknown) => void };
  },
) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");

  if (req.method && req.method !== "GET" && req.method !== "HEAD") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const group = typeof req.query?.group === "string" ? req.query.group.trim().toLowerCase() : "";
  const raw = req.query?.symbols;
  const requested =
    group === "commodities"
      ? COMMODITY_SYMBOLS
      : typeof raw === "string" && raw.trim()
        ? raw
            .split(",")
            .map((s) => s.trim().toUpperCase())
            .filter((s) => SAFE_SYMBOL_RE.test(s))
            .slice(0, 40)
        : DEFAULT_SYMBOLS;

  const settled = await Promise.allSettled(requested.map((sym) => fetchOne(sym)));
  const quotes: Record<string, NormalizedQuote> = {};
  let maxTs = 0;

  for (const r of settled) {
    if (r.status === "fulfilled" && r.value) {
      quotes[r.value.key] = r.value;
      if (r.value.ts > maxTs) maxTs = r.value.ts;
    }
  }

  res.setHeader(
    "Cache-Control",
    group === "commodities"
      ? "public, s-maxage=300, stale-while-revalidate=600"
      : "public, s-maxage=30, stale-while-revalidate=60",
  );
  res.status(200).json({
    source: "yahoo",
    delayed: true,
    count: Object.keys(quotes).length,
    updatedAt: maxTs || Math.floor(Date.now() / 1000),
    quotes,
  });
}
