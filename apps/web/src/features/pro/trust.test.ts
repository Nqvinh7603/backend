import { describe, expect, it } from "vitest";
import { EXIT_REASONS, isExitReason, proofItems, weekCreditLine, weekHighlight } from "./trust";
import type { ProPlan } from "./types";

const week: ProPlan = { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19000, months: 0, days: 7 };
const quarter: ProPlan = { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109000, months: 3 };

describe("checkout trust", () => {
  it("given real numbers, when listed, then only those at 20 or more show, in a fixed order", () => {
    expect(proofItems({ members: 1250, gradedThisWeek: 19, passedThisWeek: 40, paidMembers: null }, "vi")).toEqual(["1.250 thành viên", "40 bài tập và lab đã qua tuần này"]);
    expect(proofItems({ paidMembers: 20 }, "en")).toEqual(["20 people bought Pro"]);
    expect(proofItems(null, "vi")).toEqual([]);
  });

  it("given a member who never paid, when the plans include the 7-day plan, then it is highlighted with its real price", () => {
    expect(weekHighlight([quarter, week], true, "vi")).toEqual({ code: "PRO_7D", badge: "Thử trước", line: expect.stringContaining("19k đã trả được trừ") });
    expect(weekHighlight([quarter, week], false, "vi")).toBeNull();
    expect(weekHighlight([quarter, week], undefined, "vi")).toBeNull();
    expect(weekHighlight([quarter], true, "vi")).toBeNull();
  });

  it("given a week credit, when shown, then it reads as the amount deducted", () => {
    expect(weekCreditLine(19000, "vi")).toBe("Đã trừ 19k từ gói 7 ngày");
    expect(weekCreditLine(0, "vi")).toBeNull();
    expect(weekCreditLine(undefined, "en")).toBeNull();
  });

  it("given the exit survey, when a reason is sent, then it is one of the five funnel details", () => {
    expect(EXIT_REASONS).toEqual(["expensive", "not_now", "no_trust", "payment_error", "other"]);
    for (const reason of EXIT_REASONS) expect(reason).toMatch(/^[a-z0-9_-]{1,32}$/);
    expect(isExitReason("no_trust")).toBe(true);
    expect(isExitReason("cheap")).toBe(false);
  });
});
