import { describe, expect, it } from "vitest";
import { giftBody, EMPTY_GIFT } from "./gift-form";
import { proStrings } from "./pro-strings";
import { timelineSummary, type AccessTimeline } from "./pro-timeline";

const base: AccessTimeline = { max: false, maxUntil: null, proAfterMax: false, proAfterMaxDays: 0, proAfterMaxUntil: null, active: false, lifetime: false, accessUntil: null, periods: [] };

describe("timelineSummary (admin person detail)", () => {
  const text = proStrings("vi");
  it("given Max with frozen Pro, then Max until X, then Pro N days until Y", () => {
    expect(timelineSummary(text, "vi", { ...base, active: true, max: true, maxUntil: "2027-01-09T17:00:00Z", proAfterMax: true, proAfterMaxDays: 50, proAfterMaxUntil: "2027-02-28T17:00:00Z" })).toBe("Max đến hết 09/01/2027, sau đó Pro 50 ngày, đến hết 28/02/2027");
  });
  it("given Max over lifetime Pro, then lifetime continues", () => {
    expect(timelineSummary(text, "vi", { ...base, active: true, lifetime: true, max: true, maxUntil: "2027-01-09T17:00:00Z", proAfterMax: true })).toBe("Max đến hết 09/01/2027, sau đó Pro trọn đời");
  });
  it("given Pro only, lifetime, or nothing", () => {
    expect(timelineSummary(text, "vi", { ...base, active: true, accessUntil: "2027-01-09T17:00:00Z" })).toBe("Pro đến hết 09/01/2027");
    expect(timelineSummary(text, "vi", { ...base, active: true, lifetime: true })).toBe("Pro trọn đời");
    expect(timelineSummary(text, "vi", base)).toBe("Không có Pro");
  });
});

describe("gift codes can give Max", () => {
  const draft = { ...EMPTY_GIFT, code: "maxtet", maxRedemptions: "10" };
  it("given tier MAX, then the body asks the API for Max days", () => {
    expect(giftBody({ ...draft, tier: "MAX" })).toMatchObject({ body: { code: "MAXTET", days: 30, tier: "MAX" } });
  });
  it("given the default tier, then the body is a Pro gift like before (no tier field)", () => {
    const result = giftBody(draft);
    expect("body" in result && "tier" in result.body).toBe(false);
  });
});
