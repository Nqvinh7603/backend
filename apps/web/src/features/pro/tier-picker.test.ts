import { describe, expect, it } from "vitest";
import { fromPerMonth } from "./plan-note";
import { pickerTiers, planForTier, tierOf } from "./tier-picker";
import type { ProPlan } from "./types";

const pro7d: ProPlan = { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19000, months: 0, days: 7, tier: "PRO" };
const pro3: ProPlan = { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 79000, months: 3, tier: "PRO", promo: { priceVnd: 49000, remaining: 99 } };
const pro12: ProPlan = { code: "PRO_12M", name: "Pro 12 tháng", priceVnd: 199000, months: 12, tier: "PRO" };
const life: ProPlan = { code: "PRO_LIFE", name: "Pro trọn đời", priceVnd: 499000, months: 0, lifetime: true, tier: "PRO" };
const max1: ProPlan = { code: "MAX_1M", name: "Max 1 tháng", priceVnd: 99000, months: 1, tier: "MAX" };
const max3: ProPlan = { code: "MAX_3M", name: "Max 3 tháng", priceVnd: 249000, months: 3, tier: "MAX" };
const max12: ProPlan = { code: "MAX_12M", name: "Max 12 tháng", priceVnd: 699000, months: 12, tier: "MAX" };
const all = [pro7d, pro3, pro12, life, max1, max3, max12];

describe("tiers in the checkout picker", () => {
  it("given the Max flag is off (API sends no Max plan), then only Pro shows and there is no tier switch", () => {
    expect(pickerTiers([pro7d, pro3, pro12, life])).toEqual(["PRO"]);
  });
  it("given Max plans are sold, then both tiers show, Pro first", () => {
    expect(pickerTiers(all)).toEqual(["PRO", "MAX"]);
  });
  it("given a plan without a tier (older API), then it is Pro", () => {
    expect(tierOf({ tier: undefined })).toBe("PRO");
  });
});

describe("switching tier shows a live discount first", () => {
  const off = (codes: Record<string, number>) => (plan: ProPlan) => codes[plan.code] ?? 0;
  it("given Max 1 month is discounted, when a Pro 3 months viewer switches to Max, then Max 1 month is picked instead of Max 3 months", () => {
    expect(planForTier(all, "MAX", "PRO_3M", null, off({ MAX_1M: 51 }))).toBe("MAX_1M");
  });
  it("given no Max plan is discounted, when switching to Max, then the same-length plan is picked as before", () => {
    expect(planForTier(all, "MAX", "PRO_3M", null, off({ PRO_3M: 46 }))).toBe("MAX_3M");
  });
  it("given the viewer picked Max 12 months earlier, when coming back to Max during a discount, then their own pick wins", () => {
    expect(planForTier(all, "MAX", "PRO_3M", "MAX_12M", off({ MAX_1M: 51 }))).toBe("MAX_12M");
  });
  it("given two discounted plans in a tier, then the deeper discount is picked", () => {
    expect(planForTier(all, "PRO", "MAX_1M", null, off({ PRO_3M: 46, PRO_12M: 25 }))).toBe("PRO_3M");
    expect(planForTier(all, "PRO", "MAX_1M", null, off({ PRO_3M: 20, PRO_12M: 25 }))).toBe("PRO_12M");
  });
});

describe("switching tier keeps the selection sensible", () => {
  it("given Pro 3 months selected, when switching to Max, then Max 3 months is picked", () => {
    expect(planForTier(all, "MAX", "PRO_3M")).toBe("MAX_3M");
  });
  it("given Pro 12 months selected, when switching to Max, then Max 12 months is picked", () => {
    expect(planForTier(all, "MAX", "PRO_12M")).toBe("MAX_12M");
  });
  it("given lifetime or 7-day Pro selected (no Max of that length), when switching to Max, then Max 3 months is picked", () => {
    expect(planForTier(all, "MAX", "PRO_LIFE")).toBe("MAX_3M");
    expect(planForTier(all, "MAX", "PRO_7D")).toBe("MAX_3M");
  });
  it("given Max 1 month selected and no earlier Pro pick, when switching to Pro, then Pro 3 months is picked (there is no Pro 1 month)", () => {
    expect(planForTier(all, "PRO", "MAX_1M")).toBe("PRO_3M");
  });
  it("given the user picked Pro 12 earlier, when coming back to Pro, then Pro 12 is picked again", () => {
    expect(planForTier(all, "PRO", "MAX_3M", "PRO_12M")).toBe("PRO_12M");
  });
  it("given a remembered plan that is no longer sold, then it falls back to the same-length plan", () => {
    expect(planForTier(all, "MAX", "PRO_12M", "MAX_6M")).toBe("MAX_12M");
  });
  it("given the current plan is already in the tier, then it stays", () => {
    expect(planForTier(all, "MAX", "MAX_1M")).toBe("MAX_1M");
  });
  it("given nothing selected yet, then the 3-month plan of the tier is picked", () => {
    expect(planForTier(all, "MAX", null)).toBe("MAX_3M");
  });
  it("given a tier with no plans (flag off), then nothing is picked", () => {
    expect(planForTier([pro3, pro12], "MAX", "PRO_3M")).toBeNull();
  });
});

describe("headline price on the /pro tier cards", () => {
  it("given Pro plans with a 3-month launch offer, then the headline is the lowest per-month price (49.000đ / 3 ≈ 16.000đ)", () => {
    expect(fromPerMonth([pro7d, pro3, pro12, life])).toBe(16000);
  });
  it("given Max plans, then the headline is the 12-month per-month price", () => {
    expect(fromPerMonth([max1, max3, max12])).toBe(58000);
  });
  it("given only lifetime or day plans, then there is no per-month headline", () => {
    expect(fromPerMonth([pro7d, life])).toBeNull();
  });
});
