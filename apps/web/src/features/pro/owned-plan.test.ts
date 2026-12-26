import { describe, expect, it } from "vitest";
import { addedLine, ownedLine, ownedPlan } from "./owned-plan";
import type { ProPlan, ProStatus } from "./types";

const NOW = Date.parse("2026-12-26T03:00:00Z");
const END = "2027-03-25T02:00:00Z"; // 09:00 ngày 25/03 giờ Việt Nam
const status = (patch: Partial<ProStatus>) => ({ bypass: false, entitlement: { source: "PAYMENT", expiresAt: END }, ...patch }) as ProStatus;
const pro3: ProPlan = { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109_000, months: 3, tier: "PRO" };
const max3: ProPlan = { code: "MAX_3M", name: "Max 3 tháng", priceVnd: 249_000, months: 3, tier: "MAX" };

describe("ownedPlan", () => {
  it("Given Pro bought until 25/03, Then the Pro card says so and new time starts there; Max is still for sale", () => {
    const owned = ownedPlan(status({}), "PRO", NOW)!;
    expect(owned.state).toBe("owned");
    expect(ownedLine("vi", owned)).toBe("Đang dùng tới hết 25/03/2027. Mua thêm thì cộng tiếp từ 25/03/2027.");
    expect(addedLine("vi", owned, pro3, NOW)).toBe("Cộng tiếp từ 25/03/2027, dùng tới hết 25/06/2027");
    expect(ownedPlan(status({}), "MAX", NOW)).toBeNull();
  });

  it("Given Max with Pro kept behind it, Then Max adds after Max and Pro adds after that Pro", () => {
    const both = status({ max: { until: "2027-02-01T02:00:00Z", proAfter: true, proDays: 52, proUntil: END, proLifetime: false } });
    const max = ownedPlan(both, "MAX", NOW)!;
    expect(ownedLine("vi", max)).toBe("Đang dùng tới hết 01/02/2027. Mua thêm thì cộng tiếp từ 01/02/2027.");
    expect(addedLine("vi", max, max3, NOW)).toBe("Cộng tiếp từ 01/02/2027, dùng tới hết 01/05/2027");
    const pro = ownedPlan(both, "PRO", NOW)!;
    expect(pro.state).toBe("queued");
    expect(ownedLine("vi", pro)).toBe("Đã gồm trong Pro Max của bạn. Mua thêm thì cộng tiếp từ 25/03/2027.");
  });

  it("Given a gift or a trial, Then it is not treated as a purchase", () => {
    const owned = ownedPlan(status({ entitlement: { source: "MANUAL", expiresAt: END } }), "PRO", NOW)!;
    expect(owned.state).toBe("gifted");
    expect(ownedLine("en", owned)).toContain("Gifted Pro");
  });

  it("Given lifetime Pro, an ended plan, no plan, or staff, Then nothing wrong is claimed", () => {
    expect(ownedPlan(status({ lifetime: true, entitlement: { source: "PAYMENT", expiresAt: null } }), "PRO", NOW)).toEqual({ state: "lifetime" });
    expect(ownedPlan(status({ entitlement: { source: "PAYMENT", expiresAt: "2026-12-01T00:00:00Z" } }), "PRO", NOW)).toBeNull();
    expect(ownedPlan(status({ entitlement: null }), "PRO", NOW)).toBeNull();
    expect(ownedPlan(status({ bypass: true }), "PRO", NOW)).toBeNull();
    expect(ownedPlan(null, "PRO", NOW)).toBeNull();
  });
});
