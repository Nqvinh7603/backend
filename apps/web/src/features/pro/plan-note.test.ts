import { describe, expect, it } from "vitest";
import { perMonthVnd, planNote } from "./plan-note";
import { planOrder, type ProPlan } from "./types";
import { preferredPlan } from "./upsell";

const week: ProPlan = { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19000, months: 0, days: 7 };
const month: ProPlan = { code: "PRO_1M", name: "Pro 1 tháng", priceVnd: 45000, months: 1 };
const quarter: ProPlan = { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109000, months: 3 };
const year: ProPlan = { code: "PRO_12M", name: "Pro 12 tháng", priceVnd: 199000, months: 12 };
const life: ProPlan = { code: "PRO_LIFE", name: "Pro trọn đời", priceVnd: 299000, months: 1, lifetime: true };

describe("per-month price", () => {
  it("Given a price over months, Then rounded to the nearest 1.000đ", () => {
    expect(perMonthVnd(109000, 3)).toBe(36000); // 36.333
    expect(perMonthVnd(199000, 12)).toBe(17000); // 16.583
    expect(perMonthVnd(79000, 3)).toBe(26000); // launch price before 13/12
    expect(perMonthVnd(37500, 3)).toBe(13000); // .5 rounds up
  });

  it("Given no months (a day plan), Then no per-month price", () => {
    expect(perMonthVnd(19000, 0)).toBeNull();
  });
});

describe("plan note under the price", () => {
  it("Given the 3-month plan, Then ≈ per month from the shown price and the Most popular badge", () => {
    expect(planNote(quarter, 109000, "vi")).toEqual({ popular: true, lines: ["≈ 36.000đ/tháng"] });
    expect(planNote(quarter, 109000, "en")).toEqual({ popular: true, lines: ["≈ 36.000đ/month"] });
  });

  it("Given a discounted shown price (launch promo or voucher), Then the per-month line follows it", () => {
    expect(planNote(quarter, 79000, "vi").lines).toEqual(["≈ 26.000đ/tháng"]);
  });

  it("Given the 12-month plan, Then ≈ per month plus the milk tea / coffee line", () => {
    expect(planNote(year, 199000, "vi")).toEqual({ popular: false, lines: ["≈ 17.000đ/tháng", "rẻ hơn 1 ly trà sữa mỗi tháng"] });
    expect(planNote(year, 199000, "en").lines).toEqual(["≈ 17.000đ/month", "less than a coffee a month"]);
    expect(planNote(year, 149000, "vi").lines).toContain("rẻ hơn 1 ly trà sữa mỗi tháng");
  });

  it("Given the 12-month plan at its 2027 price, Then only the price per month: 29.000đ is no longer below a milk tea", () => {
    expect(planNote(year, 349000, "vi").lines).toEqual(["≈ 29.000đ/tháng"]);
    expect(planNote(year, 349000, "en").lines).toEqual(["≈ 29.000đ/month"]);
  });

  it("Given the 7-day plan, Then the cram line and no per-month price", () => {
    expect(planNote(week, 19000, "vi")).toEqual({ popular: false, lines: ["Ôn cấp tốc trước buổi phỏng vấn"] });
    expect(planNote(week, 19000, "en").lines).toEqual(["Cram before an interview"]);
  });

  it("Given the 1-month plan, Then nothing extra; lifetime says pay once", () => {
    expect(planNote(month, 45000, "vi")).toEqual({ popular: false, lines: [] });
    expect(planNote(life, 299000, "vi").lines).toEqual(["Trả một lần"]);
  });
});

describe("plan order and preselection with a day plan", () => {
  it("Given every plan, Then 7 days first and lifetime last", () => {
    expect([life, year, quarter, month, week].sort(planOrder).map((plan) => plan.code)).toEqual(["PRO_7D", "PRO_1M", "PRO_3M", "PRO_12M", "PRO_LIFE"]);
  });

  it("Given no promo, Then checkout preselects the cheapest per month, never the 7-day plan", () => {
    expect(preferredPlan([week, month, quarter, year])?.code).toBe("PRO_12M");
  });
});
