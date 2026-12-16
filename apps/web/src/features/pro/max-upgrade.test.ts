import { describe, expect, it } from "vitest";
import { maxUpgradeCopy, maxUpgradeKey, pickMaxUpgrade } from "./max-upgrade";
import type { ProPlan, ProStatus } from "./types";

const credit = { days: 80, valueVnd: 52000, priceVnd: 174000, usedVnd: 52000, payVnd: 122000, forfeitedVnd: 0 };
const max3: ProPlan = { code: "MAX_3M", name: "Pro Max 3 tháng", priceVnd: 249000, months: 3, tier: "MAX", maxDiscount: { kind: "launch", priceVnd: 174000, percentOff: 30, endsAt: "2026-12-18T17:00:00Z" }, credit };
const max1: ProPlan = { code: "MAX_1M", name: "Pro Max 1 tháng", priceVnd: 99000, months: 1, tier: "MAX", credit: { ...credit, priceVnd: 69000, usedVnd: 52000, payVnd: 17000 } };
const pro3: ProPlan = { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109000, months: 3, tier: "PRO" };
const status = (patch: Partial<ProStatus>): ProStatus => ({ tier: "PRO", bypass: false, plans: [pro3, max1, max3], paymentsEnabled: true, maxVisible: true, max: null, ...patch }) as ProStatus;

describe("Max upgrade card", () => {
  it("Given paid Pro left and Max visible, Then Max 3 months is offered at the server's credited price", () => {
    const upgrade = pickMaxUpgrade(status({}))!;
    expect(upgrade.plan.code).toBe("MAX_3M");
    expect(maxUpgradeKey(upgrade)).toBe("max-upgrade:MAX_3M:122000");
    const copy = maxUpgradeCopy("vi", upgrade);
    expect(copy.title).toBe("Lên Pro Max 3 tháng, chỉ trả 122.000đ");
    expect(copy.body).toBe("80 ngày Pro bạn đã trả (trị giá 52.000đ) được trừ thẳng vào giá Max 174.000đ, giá ra mắt tới 18-12. Max có mọi thứ của Pro, cộng mọi bài Review PR, mọi lab xử lý sự cố và huy hiệu kỹ năng trên hồ sơ.");
    expect(copy.href).toBe("/me/pro/?plan=MAX_3M");
  });

  it("Given no Max 3 months with a credit, Then the first Max plan with one", () => {
    expect(pickMaxUpgrade(status({ plans: [pro3, max1, { ...max3, credit: null }] }))?.plan.code).toBe("MAX_1M");
  });

  it("Given Max hidden, Max already running, gifted Pro only (no credit) or nothing taken off, Then no card", () => {
    expect(pickMaxUpgrade(status({ maxVisible: false }))).toBeNull();
    expect(pickMaxUpgrade(status({ max: { until: "2027-03-01T00:00:00Z", proAfter: false, proDays: 0, proLifetime: false } }))).toBeNull();
    expect(pickMaxUpgrade(status({ plans: [pro3, { ...max3, credit: null }] }))).toBeNull();
    expect(pickMaxUpgrade(status({ plans: [{ ...max3, credit: { ...credit, usedVnd: 0, payVnd: 174000 } }] }))).toBeNull();
    expect(pickMaxUpgrade(null)).toBeNull();
  });

  it("Given English and no launch end, Then the copy has no deadline", () => {
    const copy = maxUpgradeCopy("en", { plan: { ...max3, maxDiscount: null }, credit });
    expect(copy.title).toBe("Move up to Pro Max for 3 months, pay only 122.000đ");
    expect(copy.body).not.toContain("launch price");
  });
});
