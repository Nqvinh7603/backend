import { describe, expect, it } from "vitest";
import { interviewBadge, paidThisWeekLine } from "./checkout-hints";
import { shouldAutoCreate } from "./checkout-flow";
import type { ProPlan, ProStatus } from "./types";

describe("social proof line", () => {
  it("Given 3 or more paying members this week, Then the real number in the member's language", () => {
    expect(paidThisWeekLine(3, "vi")).toBe("3 người đã mở Pro tuần này");
    expect(paidThisWeekLine(1250, "vi")).toBe("1.250 người đã mở Pro tuần này");
    expect(paidThisWeekLine(12, "en")).toBe("12 people opened Pro this week");
  });

  it("Given fewer than 3, no number or an old API, Then no line at all", () => {
    expect(paidThisWeekLine(2, "vi")).toBeNull();
    expect(paidThisWeekLine(0, "en")).toBeNull();
    expect(paidThisWeekLine(null, "vi")).toBeNull();
    expect(paidThisWeekLine(undefined, "vi")).toBeNull();
  });
});

describe("7-day plan badge", () => {
  it("Given an interview within 10 days, Then only the 7-day plan gets the badge", () => {
    expect(interviewBadge("PRO_7D", true, "vi")).toBe("Hợp cho buổi phỏng vấn sắp tới");
    expect(interviewBadge("PRO_7D", true, "en")).toBe("Fits your upcoming interview");
    expect(interviewBadge("PRO_3M", true, "vi")).toBeNull();
  });

  it("Given no interview soon (or an old API), Then no badge", () => {
    expect(interviewBadge("PRO_7D", false, "vi")).toBeNull();
    expect(interviewBadge("PRO_7D", undefined, "vi")).toBeNull();
  });

  it("Given an interview soon and an open order, When checkout decides, Then it never creates another order", () => {
    const week: ProPlan = { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19000, months: 0, days: 7 };
    const quarter: ProPlan = { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109000, months: 3 };
    const open = { code: "SR2X", plan: "PRO_3M", amountVnd: 109000, months: 3, status: "PENDING", createdAt: "", expiresAt: "" } as const;
    const status: Pick<ProStatus, "paymentsEnabled" | "bypass" | "lifetime" | "order" | "plans" | "interviewSoon"> = { paymentsEnabled: true, bypass: false, lifetime: false, order: open, plans: [week, quarter], interviewSoon: true };
    // The badge does not change the plan the page picks: the default stays the popular plan.
    expect(shouldAutoCreate(status, "PRO_3M", { requested: true })).toBe(false);
    expect(shouldAutoCreate(status, "PRO_7D", { requested: true })).toBe(false);
  });
});
