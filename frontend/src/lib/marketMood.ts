import type { Analytics, Quote, Row } from "../types/market";
import { computeCompositeMomentum } from "./momentum";

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export type MoodTone = "extreme-fear" | "fear" | "neutral" | "greed" | "extreme-greed";

export interface MoodPillar {
  id: string;
  label: string;
  score: number;
  weight: number;
  rawLabel: string;
  detail: string;
}

export interface MarketMoodResult {
  score: number | null;
  zone: string;
  tone: MoodTone;
  summary: string;
  pillars: MoodPillar[];
  pricedCount: number;
  shareText: string;
}

export function classifyMood(score: number): { zone: string; tone: MoodTone; summary: string } {
  if (score < 25) {
    return {
      zone: "Extreme Fear",
      tone: "extreme-fear",
      summary: "Broad selling pressure with weak trend participation and defensive volatility.",
    };
  }
  if (score < 45) {
    return {
      zone: "Fear",
      tone: "fear",
      summary: "Market breadth is tilted negative; fewer stocks are holding key moving averages.",
    };
  }
  if (score < 56) {
    return {
      zone: "Neutral",
      tone: "neutral",
      summary: "Two-way participation with balanced advancers, decliners, and volatility.",
    };
  }
  if (score < 76) {
    return {
      zone: "Greed",
      tone: "greed",
      summary: "Healthy risk appetite with positive breadth and firm trend alignment.",
    };
  }
  return {
    zone: "Extreme Greed",
    tone: "extreme-greed",
    summary: "Widespread rally with stretched breadth — historically a sign to watch risk carefully.",
  };
}

/**
 * Transparent 0–100 Caveat Emptor Market Mood Index.
 * Auto-renormalizes weights over whichever live pillars are available.
 *   - 35%: Breadth (Advancers / (Advancers + Declines))
 *   - 25%: Trend Participation (% of stocks above SMA50, fallback SMA20)
 *   - 20%: Volatility Regime (India VIX inverse score)
 *   - 20%: Momentum Health (% of priced stocks with composite momentum >= 55)
 */
export function computeMarketMood(params: {
  advances: number;
  declines: number;
  unchanged: number;
  aboveSma50: number;
  aboveSma20: number;
  smaTotal: number;
  indiaVixQuote?: Quote | null;
  rows: Row[];
  analytics: Record<string, Analytics>;
}): MarketMoodResult {
  const { advances, declines, aboveSma50, aboveSma20, smaTotal, indiaVixQuote, rows, analytics } = params;
  const pillars: MoodPillar[] = [];

  // 1. Breadth (35%)
  const adTotal = advances + declines;
  if (adTotal > 0) {
    const advPct = (advances / adTotal) * 100;
    pillars.push({
      id: "breadth",
      label: "Market Breadth",
      score: Math.round(clamp(advPct, 0, 100)),
      weight: 35,
      rawLabel: `${advances}↑ / ${declines}↓`,
      detail: `${advPct.toFixed(0)}% of active movers advancing`,
    });
  }

  // 2. Trend participation (25%)
  if (smaTotal > 0) {
    const useSma50 = aboveSma50 > 0 || aboveSma20 === 0;
    const trendCount = useSma50 ? aboveSma50 : aboveSma20;
    const trendPct = (trendCount / smaTotal) * 100;
    pillars.push({
      id: "trend",
      label: useSma50 ? "Above SMA 50" : "Above SMA 20",
      score: Math.round(clamp(trendPct, 0, 100)),
      weight: 25,
      rawLabel: `${trendPct.toFixed(0)}%`,
      detail: `${trendCount} of ${smaTotal} tracked stocks above ${useSma50 ? "50-day" : "20-day"} average`,
    });
  }

  // 3. Volatility regime via India VIX (20%)
  const vix = indiaVixQuote?.ltp;
  if (vix != null && Number.isFinite(vix) && vix > 0) {
    // VIX 10 -> 96 (calm/greed), VIX 15 -> 68, VIX 20 -> 40, VIX 28+ -> 5 (fear)
    const vixScore = clamp(96 - (vix - 10) * 5.2, 5, 96);
    const regime = vix < 14 ? "Calm" : vix <= 20 ? "Moderate" : "Elevated";
    pillars.push({
      id: "vix",
      label: "India VIX",
      score: Math.round(vixScore),
      weight: 20,
      rawLabel: `${vix.toFixed(2)}`,
      detail: `${regime} implied volatility (lower VIX = calmer market)`,
    });
  }

  // 4. Momentum health (20%)
  let momValid = 0;
  let momStrong = 0;
  let momSum = 0;
  for (const r of rows) {
    if (!r.quote || r.price <= 0) continue;
    const a = analytics[r.stock.symbol];
    const vol = r.quote.volume;
    const volRatio = vol > 0 && a?.avgVol20 && a.avgVol20 > 0 ? vol / a.avgVol20 : null;
    const m = computeCompositeMomentum(r, a, volRatio);
    if (m != null && Number.isFinite(m)) {
      momValid += 1;
      momSum += m;
      if (m >= 55) momStrong += 1;
    }
  }
  if (momValid >= 10) {
    const strongPct = (momStrong / momValid) * 100;
    const avgMom = momSum / momValid;
    // Blend average composite momentum with % of stocks in constructive zone
    const blended = clamp(strongPct * 0.55 + avgMom * 0.45, 0, 100);
    pillars.push({
      id: "momentum",
      label: "Momentum Health",
      score: Math.round(blended),
      weight: 20,
      rawLabel: `${avgMom.toFixed(0)} avg`,
      detail: `${strongPct.toFixed(0)}% of ${momValid} stocks scored 55+ composite momentum`,
    });
  }

  if (pillars.length === 0) {
    return {
      score: null,
      zone: "Awaiting Data",
      tone: "neutral",
      summary: "Waiting for live or end-of-day NIFTY 500 quotes to compute market mood.",
      pillars: [],
      pricedCount: 0,
      shareText: "Caveat Emptor Market Mood Index — awaiting live market data.",
    };
  }

  const totalWeight = pillars.reduce((s, p) => s + p.weight, 0);
  const weighted = pillars.reduce((s, p) => s + p.score * p.weight, 0) / totalWeight;
  const score = Math.round(clamp(weighted, 0, 100));
  const { zone, tone, summary } = classifyMood(score);

  const shareLines = [
    `Caveat Emptor Market Mood: ${score}/100 (${zone})`,
    ...pillars.map((p) => `• ${p.label}: ${p.rawLabel} (${p.score}/100)`),
    `Educational NIFTY 500 breadth & volatility snapshot — https://caveat-emptor-nse.vercel.app/`,
  ];

  return {
    score,
    zone,
    tone,
    summary,
    pillars,
    pricedCount: adTotal,
    shareText: shareLines.join("\n"),
  };
}

export interface ScorecardPillar {
  id: string;
  label: string;
  score: number;
  weight: number;
  metric: string;
  hint: string;
}

export interface StockScorecardResult {
  total: number | null;
  grade: string;
  tone: "up" | "neutral" | "warn" | "down";
  verdict: string;
  pillars: ScorecardPillar[];
  riskTier: "Low" | "Moderate" | "Elevated" | "High" | null;
  var95Pct: number | null;
  shareText: string;
}

function riskTierFromVol(annVol: number): "Low" | "Moderate" | "Elevated" | "High" {
  if (annVol < 22) return "Low";
  if (annVol < 34) return "Moderate";
  if (annVol < 48) return "Elevated";
  return "High";
}

function gradeFromScore(score: number): { grade: string; tone: "up" | "neutral" | "warn" | "down" } {
  if (score >= 78) return { grade: "A", tone: "up" };
  if (score >= 64) return { grade: "B+", tone: "up" };
  if (score >= 52) return { grade: "B", tone: "neutral" };
  if (score >= 40) return { grade: "C", tone: "warn" };
  return { grade: "D", tone: "down" };
}

/**
 * 1-Card Stock Scorecard (0–100) across 4 transparent technical & risk pillars.
 * Educational research tool — does NOT include financial advice or price targets.
 */
export function computeStockScorecard(
  row: Row,
  ana?: Analytics | null,
  sectorAvgPct?: number | null,
): StockScorecardResult {
  const price = row.price;
  const pillars: ScorecardPillar[] = [];

  if (!(price > 0) || !Number.isFinite(price)) {
    return {
      total: null,
      grade: "—",
      tone: "neutral",
      verdict: "Waiting for quote data",
      pillars: [],
      riskTier: null,
      var95Pct: null,
      shareText: `${row.stock.symbol} Scorecard — awaiting quote data.`,
    };
  }

  const vol = row.quote?.volume ?? 0;
  const volRatio = vol > 0 && ana?.avgVol20 && ana.avgVol20 > 0 ? vol / ana.avgVol20 : null;

  // 1. Momentum (30%)
  const mom = computeCompositeMomentum(row, ana, volRatio);
  if (mom != null) {
    pillars.push({
      id: "momentum",
      label: "Momentum",
      score: Math.round(clamp(mom, 0, 100)),
      weight: 30,
      metric: `${mom.toFixed(0)}/100`,
      hint: "Risk-adjusted 6M/30D return, 52W high, MA alignment, RSI/MACD & volume",
    });
  }

  // 2. Trend Structure (25%)
  const s20 = ana?.sma20 ?? null;
  const s50 = ana?.sma50 ?? null;
  if (s20 && s20 > 0 && s50 && s50 > 0) {
    let t = 10;
    if (price > s20) t += 30;
    if (price > s50) t += 35;
    if (s20 >= s50) t += 25;
    const status = price > s20 && price > s50 && s20 >= s50 ? "Uptrend" : price > s50 ? "Constructive" : "Below MA";
    pillars.push({
      id: "trend",
      label: "Trend Structure",
      score: Math.round(clamp(t, 0, 100)),
      weight: 25,
      metric: status,
      hint: `Price vs SMA20 (${s20.toFixed(1)}) & SMA50 (${s50.toFixed(1)})`,
    });
  } else if (s50 && s50 > 0) {
    const pctVs50 = ((price - s50) / s50) * 100;
    pillars.push({
      id: "trend",
      label: "Trend Structure",
      score: Math.round(clamp(50 + pctVs50 * 3, 10, 95)),
      weight: 25,
      metric: `${pctVs50 >= 0 ? "+" : ""}${pctVs50.toFixed(1)}% vs 50D`,
      hint: "Position relative to 50-day simple moving average",
    });
  }

  // 3. Breakout & Relative Strength (25%)
  const hi52 = ana?.hi52 ?? row.quote?.y52h ?? null;
  if (hi52 && hi52 > 0) {
    const dist = Math.max(0, ((hi52 - price) / hi52) * 100);
    const proxScore = clamp(100 - dist * 2.4, 5, 100);
    let combined = proxScore;
    let hint = `${dist.toFixed(1)}% below 52-week high`;
    if (sectorAvgPct != null && Number.isFinite(sectorAvgPct) && row.pct != null) {
      const rs = row.pct - sectorAvgPct;
      const rsScore = clamp(50 + rs * 12, 10, 95);
      combined = proxScore * 0.7 + rsScore * 0.3;
      hint = `${dist.toFixed(1)}% off 52W high · ${rs >= 0 ? "+" : ""}${rs.toFixed(2)}% vs sector today`;
    }
    pillars.push({
      id: "strength",
      label: "52W & RS Strength",
      score: Math.round(clamp(combined, 0, 100)),
      weight: 25,
      metric: `−${dist.toFixed(1)}% off 52W`,
      hint,
    });
  }

  // 4. Risk Stability (20%)
  const annVol = ana?.vol != null && Number.isFinite(ana.vol) && ana.vol > 0 ? ana.vol : null;
  let riskTier: StockScorecardResult["riskTier"] = null;
  let var95Pct: number | null = null;
  if (annVol != null) {
    riskTier = riskTierFromVol(annVol);
    var95Pct = Number(((annVol / Math.sqrt(252)) * 1.645).toFixed(2));
    // Lower vol = higher stability score
    const stabScore = clamp(100 - (annVol - 14) * 2.0, 10, 98);
    pillars.push({
      id: "risk",
      label: "Risk Stability",
      score: Math.round(stabScore),
      weight: 20,
      metric: `${riskTier} (${annVol.toFixed(0)}% vol)`,
      hint: `Estimated 1-day 95% VaR: −${var95Pct.toFixed(2)}% (historical volatility proxy)`,
    });
  }

  if (pillars.length === 0) {
    return {
      total: null,
      grade: "—",
      tone: "neutral",
      verdict: "Insufficient indicator history",
      pillars: [],
      riskTier,
      var95Pct,
      shareText: `${row.stock.symbol} Scorecard — insufficient history.`,
    };
  }

  const totalW = pillars.reduce((s, p) => s + p.weight, 0);
  const total = Math.round(clamp(pillars.reduce((s, p) => s + p.score * p.weight, 0) / totalW, 0, 100));
  const { grade, tone } = gradeFromScore(total);
  const trendLabel = total >= 70 ? "Strong Setup" : total >= 55 ? "Constructive" : total >= 42 ? "Mixed" : "Weak Technicals";
  const verdict = riskTier ? `${trendLabel} · ${riskTier} Risk` : trendLabel;
  const ticker = row.stock.symbol.replace(/\.NS$/i, "").replace(/\.BO$/i, "");

  const shareText = [
    `${ticker} Scorecard on Caveat Emptor: ${total}/100 (Grade ${grade}) — ${verdict}`,
    ...pillars.map((p) => `• ${p.label}: ${p.metric} (${p.score}/100)`),
    `Educational technical snapshot (not investment advice): https://caveat-emptor-nse.vercel.app/stocks/${ticker.toLowerCase()}/`,
  ].join("\n");

  return {
    total,
    grade,
    tone,
    verdict,
    pillars,
    riskTier,
    var95Pct,
    shareText,
  };
}
