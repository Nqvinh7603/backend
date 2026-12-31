import { describe, expect, it } from "vitest";
import { interviewBadge, paidThisWeekLine } from "./checkout-hints";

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
});
