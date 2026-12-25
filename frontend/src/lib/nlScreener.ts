import type { Analytics, Row } from "../types/market";
import { computeCompositeMomentum } from "./momentum";

export type NlFilterKind =
  | "near52h"
  | "near52l"
  | "aboveSma50"
  | "belowSma50"
  | "aboveSma20"
  | "rsiRange"
  | "momMin"
  | "volRatioMin"
  | "chgMin"
  | "chgMax"
  | "lowRisk"
  | "sector";

export interface NlFilterChip {
  id: string;
  kind: NlFilterKind;
  label: string;
  min?: number;
  max?: number;
  sector?: string;
}

const SECTOR_ALIASES: Array<{ keywords: string[]; label: string }> = [
  { keywords: ["bank", "banking", "banks", "psu bank"], label: "Bank" },
  { keywords: ["it", "tech", "software", "infotech"], label: "IT" },
  { keywords: ["pharma", "health", "healthcare", "hospital", "med"], label: "Pharma" },
  { keywords: ["auto", "automobile", "ev", "tyre", "motor"], label: "Auto" },
  { keywords: ["fmcg", "consumer", "staple"], label: "FMCG" },
  { keywords: ["metal", "steel", "mining", "aluminium"], label: "Metal" },
  { keywords: ["energy", "oil", "gas", "petro", "refiner"], label: "Energy" },
  { keywords: ["power", "utility", "utilities"], label: "Power" },
  { keywords: ["realty", "real estate", "housing"], label: "Realty" },
  { keywords: ["finance", "financial", "nbfc", "insurance"], label: "Financial" },
  { keywords: ["infra", "infrastructure", "construction"], label: "Infra" },
  { keywords: ["chemical", "chemicals", "fertilizer"], label: "Chemical" },
  { keywords: ["cement"], label: "Cement" },
  { keywords: ["telecom"], label: "Telecom" },
  { keywords: ["defence", "defense", "aerospace"], label: "Defence" },
];

export interface NlPreset {
  id: string;
  label: string;
  query: string;
}

export const NL_PRESETS: NlPreset[] = [
  { id: "breakout", label: "Near 52W High", query: "near 52w high above sma 50" },
  { id: "mom", label: "Momentum > 70", query: "momentum > 70 volume > 1.5x" },
  { id: "oversold", label: "Oversold RSI < 35", query: "oversold rsi < 35" },
  { id: "vol", label: "Volume Surge > 2×", query: "volume > 2x gainers" },
  { id: "calm", label: "Low-Risk Uptrend", query: "low risk above sma 50 momentum > 55" },
];

/**
 * Deterministic, <1ms natural-language parser for NIFTY 500 technical scans.
 * Zero LLM cost, zero latency, transparent active filter chips.
 */
export function parseNlQuery(raw: string): NlFilterChip[] {
  const q = raw.trim().toLowerCase();
  if (!q) return [];
  const chips: NlFilterChip[] = [];

  // 52W high / low proximity
  if (/(near|within|close to)\s*(\d+%?\s*)?(52w|52-week|52 week)?\s*high/.test(q) || /\b52w\s*high\b/.test(q) || /\bbreakout\b/.test(q)) {
    const pctMatch = q.match(/within\s*(\d+(?:\.\d+)?)\s*%/);
    const maxDist = pctMatch ? Number(pctMatch[1]) : 7;
    chips.push({ id: "near52h", kind: "near52h", label: `Within ${maxDist}% of 52W High`, max: maxDist });
  }
  if (/(near|within|close to)\s*(\d+%?\s*)?(52w|52-week|52 week)?\s*low/.test(q) || /\b52w\s*low\b/.test(q)) {
    const pctMatch = q.match(/within\s*(\d+(?:\.\d+)?)\s*%/);
    const maxDist = pctMatch ? Number(pctMatch[1]) : 10;
    chips.push({ id: "near52l", kind: "near52l", label: `Within ${maxDist}% of 52W Low`, max: maxDist });
  }

  // Moving averages
  if (/\babove\s*(sma|ma)?\s*50\b|\buptrend\b/.test(q)) {
    chips.push({ id: "aboveSma50", kind: "aboveSma50", label: "Price > SMA 50" });
  }
  if (/\bbelow\s*(sma|ma)?\s*50\b|\bdowntrend\b/.test(q)) {
    chips.push({ id: "belowSma50", kind: "belowSma50", label: "Price < SMA 50" });
  }
  if (/\babove\s*(sma|ma)?\s*20\b/.test(q)) {
    chips.push({ id: "aboveSma20", kind: "aboveSma20", label: "Price > SMA 20" });
  }

  // RSI ranges / thresholds
  const rsiRange = q.match(/\brsi\s*(?:between\s*)?(\d{1,2})\s*(?:-|to|and)\s*(\d{1,2})\b/);
  const rsiLt = q.match(/\brsi\s*(?:<|<=|below|under)\s*(\d{1,2})\b/);
  const rsiGt = q.match(/\brsi\s*(?:>|>=|above|over)\s*(\d{1,2})\b/);
  if (rsiRange) {
    const lo = Math.min(Number(rsiRange[1]), Number(rsiRange[2]));
    const hi = Math.max(Number(rsiRange[1]), Number(rsiRange[2]));
    chips.push({ id: "rsiRange", kind: "rsiRange", label: `RSI ${lo}–${hi}`, min: lo, max: hi });
  } else if (rsiLt) {
    const hi = Number(rsiLt[1]);
    chips.push({ id: "rsiRange", kind: "rsiRange", label: `RSI < ${hi}`, max: hi });
  } else if (rsiGt) {
    const lo = Number(rsiGt[1]);
    chips.push({ id: "rsiRange", kind: "rsiRange", label: `RSI > ${lo}`, min: lo });
  } else if (/\boversold\b/.test(q)) {
    chips.push({ id: "rsiRange", kind: "rsiRange", label: "RSI < 35 (Oversold)", max: 35 });
  } else if (/\boverbought\b/.test(q)) {
    chips.push({ id: "rsiRange", kind: "rsiRange", label: "RSI > 70 (Overbought)", min: 70 });
  }

  // Momentum score
  const momMatch = q.match(/\bmom(?:entum)?\s*(?:>|>=|above|over)?\s*(\d{1,2})\b/);
  if (momMatch) {
    const minMom = Number(momMatch[1]);
    chips.push({ id: "momMin", kind: "momMin", label: `Momentum ≥ ${minMom}`, min: minMom });
  } else if (/\bstrong\s*momentum\b|\bhigh\s*momentum\b/.test(q)) {
    chips.push({ id: "momMin", kind: "momMin", label: "Momentum ≥ 68", min: 68 });
  }

  // Volume ratio
  const volMatch = q.match(/\bvol(?:ume)?\s*(?:>|>=|above|over)?\s*(\d+(?:\.\d+)?)\s*x\b/);
  if (volMatch) {
    const minV = Number(volMatch[1]);
    chips.push({ id: "volRatioMin", kind: "volRatioMin", label: `Volume ≥ ${minV}× avg`, min: minV });
  } else if (/\b(high|unusual|heavy|surge)\s*vol(?:ume)?\b|\bvolume\s*(surge|spike|shockers?)\b/.test(q)) {
    chips.push({ id: "volRatioMin", kind: "volRatioMin", label: "Volume ≥ 1.8× avg", min: 1.8 });
  }

  // Day change %
  const chgGt = q.match(/\b(?:chg|change|up|gain(?:ing)?)\s*(?:>|>=|above|over)?\s*(\d+(?:\.\d+)?)\s*%/);
  const chgLt = q.match(/\b(?:down|drop|fall(?:ing)?)\s*(?:>|>=|below)?\s*(\d+(?:\.\d+)?)\s*%/);
  if (chgGt) {
    const minC = Number(chgGt[1]);
    chips.push({ id: "chgMin", kind: "chgMin", label: `Day ≥ +${minC}%`, min: minC });
  } else if (/\bgainers?\b/.test(q)) {
    chips.push({ id: "chgMin", kind: "chgMin", label: "Advancing (> 0%)", min: 0.01 });
  }
  if (chgLt) {
    const maxC = -Math.abs(Number(chgLt[1]));
    chips.push({ id: "chgMax", kind: "chgMax", label: `Day ≤ ${maxC}%`, max: maxC });
  } else if (/\blosers?\b/.test(q)) {
    chips.push({ id: "chgMax", kind: "chgMax", label: "Declining (< 0%)", max: -0.01 });
  }

  // Low risk / calm volatility
  if (/\blow\s*(?:risk|vol(?:atility)?)\b|\bcalm\b|\bdefensive\b/.test(q)) {
    chips.push({ id: "lowRisk", kind: "lowRisk", label: "Low Vol (< 28%)", max: 28 });
  }

  // Sector match
  for (const s of SECTOR_ALIASES) {
    if (s.keywords.some((kw) => new RegExp(`\\b${kw}\\b`, "i").test(q))) {
      chips.push({ id: `sector-${s.label}`, kind: "sector", label: `Sector: ${s.label}`, sector: s.label });
      break;
    }
  }

  return chips;
}

export function applyNlFilters(
  rows: Row[],
  analytics: Record<string, Analytics>,
  chips: NlFilterChip[],
): Row[] {
  if (chips.length === 0) return rows;
  return rows.filter((r) => {
    const a = analytics[r.stock.symbol];
    const price = r.price;
    if (!(price > 0) || !Number.isFinite(price)) return false;

    for (const c of chips) {
      if (c.kind === "near52h") {
        const hi = a?.hi52 ?? r.quote?.y52h;
        if (!hi || hi <= 0) return false;
        const dist = ((hi - price) / hi) * 100;
        if (dist > (c.max ?? 7) || dist < -0.5) return false;
      } else if (c.kind === "near52l") {
        const lo = a?.lo52 ?? r.quote?.y52l;
        if (!lo || lo <= 0) return false;
        const dist = ((price - lo) / lo) * 100;
        if (dist > (c.max ?? 10) || dist < -0.5) return false;
      } else if (c.kind === "aboveSma50") {
        if (!a?.sma50 || price <= a.sma50) return false;
      } else if (c.kind === "belowSma50") {
        if (!a?.sma50 || price >= a.sma50) return false;
      } else if (c.kind === "aboveSma20") {
        if (!a?.sma20 || price <= a.sma20) return false;
      } else if (c.kind === "rsiRange") {
        const rsi = a?.rsi;
        if (rsi == null || !Number.isFinite(rsi)) return false;
        if (c.min != null && rsi < c.min) return false;
        if (c.max != null && rsi > c.max) return false;
      } else if (c.kind === "momMin") {
        const vol = r.quote?.volume ?? 0;
        const vr = vol > 0 && a?.avgVol20 && a.avgVol20 > 0 ? vol / a.avgVol20 : null;
        const m = computeCompositeMomentum(r, a, vr);
        if (m == null || m < (c.min ?? 65)) return false;
      } else if (c.kind === "volRatioMin") {
        const vol = r.quote?.volume ?? 0;
        if (!vol || !a?.avgVol20 || a.avgVol20 <= 0) return false;
        if (vol / a.avgVol20 < (c.min ?? 1.8)) return false;
      } else if (c.kind === "chgMin") {
        if (r.pct == null || r.pct < (c.min ?? 0)) return false;
      } else if (c.kind === "chgMax") {
        if (r.pct == null || r.pct > (c.max ?? 0)) return false;
      } else if (c.kind === "lowRisk") {
        if (a?.vol == null || a.vol > (c.max ?? 28)) return false;
      } else if (c.kind === "sector") {
        const target = (c.sector ?? "").toLowerCase();
        const hay = `${r.stock.sector} ${r.stock.subSector ?? ""} ${r.stock.name}`.toLowerCase();
        if (!hay.includes(target)) return false;
      }
    }
    return true;
  });
}
