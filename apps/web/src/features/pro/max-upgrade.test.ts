import { describe, expect, it } from "vitest";
import { withDeals } from "./auto-deal";
import { maxUpgradeCopy, maxUpgradeKey, pickMaxUpgrade } from "./max-upgrade";
import type { ProPlan, ProStatus } from "./types";

const keep = { days: 80, lifetime: false, resumesAt: "2027-03-22T05:00:00Z" };
const max3: ProPlan = { code: "MAX_3M", name: "Pro Max 3 tháng", priceVnd: 249000, months: 3, tier: "MAX", maxDiscount: { kind: "launch", priceVnd: 174000, percentOff: 30, endsAt: "2026-12-18T17:00:00Z" }, keep };
const max1: ProPlan = { code: "MAX_1M", name: "Pro Max 1 tháng", priceVnd: 99000, months: 1, tier: "MAX", keep };
const pro3: ProPlan = { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109000, months: 3, tier: "PRO" };
const paid = { source: "PAYMENT" as const, expiresAt: "2027-03-12T05:00:00Z" };
const status = (patch: Partial<ProStatus>): ProStatus => ({ tier: "PRO", bypass: false, plans: [pro3, max1, max3], paymentsEnabled: true, maxVisible: true, max: null, lifetime: false, entitlement: paid, ...patch }) as ProStatus;

describe("Max upgrade card", () => {
  it("Given paid Pro left and Max visible, Then Max 3 months is offered at the Max price, with no Pro money taken off", () => {
    const upgrade = pickMaxUpgrade(status({}))!;
    expect(upgrade.plan.code).toBe("MAX_3M");
    expect(upgrade.payVnd).toBe(174000);
    expect(maxUpgradeKey(upgrade)).toBe("max-upgrade:MAX_3M:174000");
    const copy = maxUpgradeCopy("vi", upgrade);
    expect(copy.title).toBe("Lên Pro Max 3 tháng, 174.000đ");
    expect(copy.body).toBe("80 ngày Pro còn lại của bạn tạm dừng và chạy tiếp khi Max hết. Max có mọi thứ của Pro, cộng mọi bài Review PR và mọi lab xử lý sự cố. Gói này gồm luôn khoá Tự viết một ví điện tử trong lúc Max còn hạn. Giá ra mắt tới 18/12.");
    expect(copy.href).toBe("/me/pro/?plan=MAX_3M");
  });

  it("Given no Max 3 months on sale, Then the first Max plan", () => {
    expect(pickMaxUpgrade(status({ plans: [pro3, max1] }))?.plan.code).toBe("MAX_1M");
  });

  it("Given Max hidden, Max already running, gifted or lifetime Pro, or no Max plan, Then no card", () => {
    expect(pickMaxUpgrade(status({ maxVisible: false }))).toBeNull();
    expect(pickMaxUpgrade(status({ max: { until: "2027-03-01T00:00:00Z", proAfter: false, proDays: 0, proLifetime: false } }))).toBeNull();
    expect(pickMaxUpgrade(status({ entitlement: { ...paid, source: "INVITE" } }))).toBeNull();
    expect(pickMaxUpgrade(status({ lifetime: true }))).toBeNull();
    expect(pickMaxUpgrade(status({ entitlement: null }))).toBeNull();
    expect(pickMaxUpgrade(status({ plans: [pro3] }))).toBeNull();
    expect(pickMaxUpgrade(null)).toBeNull();
  });

  it("Given English and no launch end, Then the copy has no deadline", () => {
    const copy = maxUpgradeCopy("en", { plan: { ...max3, maxDiscount: null }, payVnd: 249000 });
    expect(copy.title).toBe("Move up to Pro Max for 3 months, 249.000đ");
    expect(copy.body).toContain("Your remaining 80 days of Pro pause and resume when Max ends.");
    expect(copy.body).not.toContain("Launch price");
  });

  // 24/12/2026: 12 views of "Max 3 months, 249.000đ" while Max 1 month was 49.000đ at checkout.
  it("Given a deal the server applies to Max 1 month, Then that plan is offered at the price paid, with its end date and regular price", () => {
    const deal = { planCode: "MAX_1M", priceVnd: 49_000, endsAt: "2026-12-27T17:00:00Z" };
    const plans = withDeals([pro3, max1, { ...max3, maxDiscount: null }], [deal]);
    const upgrade = pickMaxUpgrade(status({ plans }))!;
    expect([upgrade.plan.code, upgrade.payVnd, maxUpgradeKey(upgrade)]).toEqual(["MAX_1M", 49_000, "max-upgrade:MAX_1M:49000"]);
    const copy = maxUpgradeCopy("vi", upgrade);
    expect(copy.title).toBe("Lên Pro Max 1 tháng, 49.000đ");
    expect(copy.body).toContain("Giá ưu đãi tới 27/12, giá thường 99.000đ.");
    expect(copy.href).toBe("/me/pro/?plan=MAX_1M");
    expect(maxUpgradeCopy("en", upgrade).title).toBe("Move up to Pro Max for 1 month, 49.000đ");
  });

  it("Given two discounted Max plans, Then the deeper discount, or the one the checkout quote says", () => {
    const plans = withDeals([pro3, max1, max3], [{ planCode: "MAX_1M", priceVnd: 79_000, endsAt: null }]);
    expect(pickMaxUpgrade(status({ plans }))?.plan.code).toBe("MAX_3M");
    expect(pickMaxUpgrade(status({ plans: [pro3, max1, max3] }), (plan) => (plan.code === "MAX_1M" ? 51 : 0))?.plan.code).toBe("MAX_1M");
  });
});
