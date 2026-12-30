/**
 * Pure Indian equity statutory transaction cost & holding-period tax bucket estimator.
 * For educational paper-trading simulation only — not tax or investment advice.
 */

export type ProductType = "CNC" | "MIS";

export interface StatutoryBreakdown {
  product: ProductType;
  side: "buy" | "sell";
  turnover: number;
  brokerage: number;
  stt: number;
  exchangeFee: number;
  sebiFee: number;
  gst: number;
  stampDuty: number;
  totalCharges: number;
  netAmount: number;
  breakevenMovePct: number;
  breakevenPrice: number;
}

/**
 * Estimates NSE equity charges (discount-broker model: ₹0 CNC delivery brokerage,
 * min(₹20, 0.03%) MIS intraday brokerage; STT 0.1% both sides CNC / 0.025% sell MIS;
 * NSE tx ~0.00297%, SEBI ₹10/Cr, GST 18% on brokerage+tx+sebi, Stamp Duty 0.015% buy CNC / 0.003% buy MIS).
 */
export function estimateIndianCharges(
  side: "buy" | "sell",
  qty: number,
  price: number,
  product: ProductType = "CNC",
): StatutoryBreakdown {
  const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 0;
  const safePrice = Number.isFinite(price) && price > 0 ? price : 0;
  const turnover = safeQty * safePrice;

  if (turnover <= 0) {
    return {
      product,
      side,
      turnover: 0,
      brokerage: 0,
      stt: 0,
      exchangeFee: 0,
      sebiFee: 0,
      gst: 0,
      stampDuty: 0,
      totalCharges: 0,
      netAmount: 0,
      breakevenMovePct: 0,
      breakevenPrice: safePrice,
    };
  }

  const brokerage = product === "CNC" ? 0 : Math.min(20, turnover * 0.0003);
  const stt = product === "CNC" ? turnover * 0.001 : side === "sell" ? turnover * 0.00025 : 0;
  const exchangeFee = turnover * 0.0000297;
  const sebiFee = turnover * 0.000001;
  const gst = (brokerage + exchangeFee + sebiFee) * 0.18;
  const stampDuty = side === "buy" ? turnover * (product === "CNC" ? 0.00015 : 0.00003) : 0;
  // AR-002: include CDSL/NSDL sell-side CNC DP charge (₹15.93 incl. GST, matches backend backtest.py 0.01593%/₹1L)
  const dpCharge = product === "CNC" && side === "sell" ? 15.93 : 0;

  const totalCharges = brokerage + stt + exchangeFee + sebiFee + gst + stampDuty + dpCharge;
  const netAmount = side === "buy" ? turnover + totalCharges : Math.max(0, turnover - totalCharges);

  // Approximate round-trip breakeven % for planning
  const roundTripEst =
    product === "CNC"
      ? totalCharges + turnover * 0.001 + exchangeFee + sebiFee + gst + (side === "buy" ? 15.93 : 0)
      : totalCharges * 1.85;
  const breakevenMovePct = (roundTripEst / turnover) * 100;
  const breakevenPrice = safePrice * (1 + breakevenMovePct / 100);

  return {
    product,
    side,
    turnover,
    brokerage,
    stt,
    exchangeFee,
    sebiFee,
    gst,
    stampDuty,
    totalCharges,
    netAmount,
    breakevenMovePct,
    breakevenPrice,
  };
}

export interface TaxBucketInfo {
  bucket: "STCG" | "LTCG";
  daysHeld: number;
  daysToLtcg: number;
  rateLabel: string;
  progressPct: number;
}

/**
 * Classifies holding period into Indian equity STCG (<365 days, 20%) vs LTCG (>=365 days, 12.5% above ₹1.25L/yr).
 * Research estimate only.
 */
export function getIndianTaxBucket(entryEpochMs: number, nowMs = Date.now()): TaxBucketInfo {
  const daysHeld = Math.max(0, Math.floor((nowMs - entryEpochMs) / 86_400_000));
  const isLtcg = daysHeld >= 365;
  return {
    bucket: isLtcg ? "LTCG" : "STCG",
    daysHeld,
    daysToLtcg: Math.max(0, 365 - daysHeld),
    rateLabel: isLtcg ? "12.5% (>₹1.25L)" : "20% est.",
    progressPct: Math.min(100, (daysHeld / 365) * 100),
  };
}

export const DEFAULT_VIRTUAL_CASH_INR = 1_000_000; // ₹10L default
