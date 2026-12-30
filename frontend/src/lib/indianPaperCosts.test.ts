import { describe, expect, it } from "vitest";
import { estimateIndianCharges } from "./indianPaperCosts";

describe("estimateIndianCharges", () => {
  it("includes the ₹15.93 CNC sell DP charge", () => {
    const charges = estimateIndianCharges("sell", 100, 1_000, "CNC");

    expect(charges.totalCharges).toBeCloseTo(119.5526, 4);
  });

  it("caps MIS brokerage at ₹20", () => {
    const charges = estimateIndianCharges("buy", 1_000, 1_000, "MIS");

    expect(charges.brokerage).toBe(20);
  });
});
