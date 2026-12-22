import { describe, expect, it } from "vitest";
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
    expect(copy.body).toBe("80 ngày Pro còn lại của bạn tạm dừng và chạy tiếp khi Max hết. Max có mọi thứ của Pro, cộng mọi bài Review PR, mọi lab xử lý sự cố và huy hiệu kỹ năng trên hồ sơ. Giá ra mắt tới 18-12.");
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
});
