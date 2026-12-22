// Vercel Serverless Function: 1Y daily OHLCV history fallback for Sensex (^BSESN) and NSE ETFs.
// Edge-cached for 4 hours and labelled Yahoo · delayed.

const INDEX_YAHOO_MAP: Record<string, string> = {
  NIFTY50: "^NSEI",
  BANKNIFTY: "^NSEBANK",
  SENSEX: "^BSESN",
  FINNIFTY: "^CNXFIN",
  MIDCPNIFTY: "^NSEMDCP50",
  NIFTYIT: "^CNXIT",
  INDIAVIX: "^INDIAVIX",
};

const SAFE_SYMBOL_RE = /^[A-Z0-9^._&-]{1,24}$/;

export default async function handler(
  req: { method?: string; query?: { symbol?: string | string[] } },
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

  const raw = typeof req.query?.symbol === "string" ? req.query.symbol.trim().toUpperCase() : "SENSEX";
  if (!SAFE_SYMBOL_RE.test(raw)) {
    res.status(400).json({ error: "Invalid symbol" });
    return;
  }
  const clean = raw.replace(/\.(NS|BO)$/i, "");
  const yahooSym = INDEX_YAHOO_MAP[clean] ?? (raw.includes(".") || raw.startsWith("^") ? raw : `${clean}.NS`);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=1d&range=1y`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const resp = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CaveatEmptor/1.0)" },
    });
    if (!resp.ok) {
      res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
      res.status(200).json({ symbol: clean, source: "yahoo", delayed: true, bars: [] });
      return;
    }
    const data = (await resp.json()) as {
      chart?: {
        result?: Array<{
          timestamp?: number[];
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
    const r = data.chart?.result?.[0];
    const tsList = r?.timestamp ?? [];
    const q = r?.indicators?.quote?.[0];
    const bars: [number, number, number, number, number, number][] = [];
    for (let i = 0; i < tsList.length; i++) {
      const c = q?.close?.[i];
      if (typeof c !== "number" || !Number.isFinite(c) || c <= 0) continue;
      const o = typeof q?.open?.[i] === "number" && (q.open[i] as number) > 0 ? (q.open[i] as number) : c;
      const h = typeof q?.high?.[i] === "number" && (q.high[i] as number) > 0 ? (q.high[i] as number) : Math.max(o, c);
      const l = typeof q?.low?.[i] === "number" && (q.low[i] as number) > 0 ? (q.low[i] as number) : Math.min(o, c);
      const v = typeof q?.volume?.[i] === "number" && (q.volume[i] as number) >= 0 ? Math.round(q.volume[i] as number) : 0;
      bars.push([tsList[i], Number(o.toFixed(2)), Number(h.toFixed(2)), Number(l.toFixed(2)), Number(c.toFixed(2)), v]);
    }
    res.setHeader("Cache-Control", "public, s-maxage=14400, stale-while-revalidate=28800");
    res.status(200).json({ symbol: clean, source: "yahoo", delayed: true, bars });
  } catch {
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    res.status(200).json({ symbol: clean, source: "yahoo", delayed: true, bars: [] });
  } finally {
    clearTimeout(timer);
  }
}
