import { describe, expect, it } from "vitest";
import { parseDeals, runningDeals, withDeals } from "./auto-deal";
import { effectivePrice, type ProPlan } from "./types";

const three: ProPlan = { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109000, months: 3 };
const year: ProPlan = { code: "PRO_12M", name: "Pro 12 tháng", priceVnd: 199000, months: 12 };
const deal = { planCode: "PRO_3M", priceVnd: 69000, endsAt: "2026-12-27T16:59:59Z" };
const byCode = (plans: ProPlan[], code: string) => plans.find((plan) => plan.code === code)!;

describe("auto-applied deals", () => {
  it("Given a deal on one plan, Then only that plan shows the lower price, with the regular one kept", () => {
    const plans = withDeals([three, year], [deal]);
    expect(effectivePrice(byCode(plans, "PRO_3M"))).toMatchObject({ price: 69000, regular: 109000 });
    expect(byCode(plans, "PRO_12M")).toBe(year);
  });

  it("Given a promo that is already cheaper, Then the deal does not replace it", () => {
    const promo = { ...three, promo: { priceVnd: 59000, remaining: 5 } };
    expect(withDeals([promo], [deal])[0]).toBe(promo);
  });

  it("Given the end time passes, Then the deal is dropped", () => {
    const end = Date.parse(deal.endsAt);
    expect(runningDeals([deal], end - 1)).toEqual([deal]);
    expect(runningDeals([deal], end)).toEqual([]);
  });

  it("Given an older API or a broken value, Then there are no deals", () => {
    expect(parseDeals(undefined)).toEqual([]);
    expect(parseDeals([null, { planCode: 3 }, deal])).toEqual([deal]);
  });
});
