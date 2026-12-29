import { describe, expect, it } from "vitest";
import { formatProLastDay } from "@/lib/pro-expiry";
import { maxSteer, maxSteerCopy, renewalEnd } from "./checkout-max-steer";
import type { ProOrder, ProPlan, ProStatus } from "./types";

const NOW = Date.parse("2026-12-21T03:00:00Z");
// Pro trả phí tới hết 15/04/2027 (giờ Việt Nam): mốc kết thúc là 00:00 ngày 16/04.
const LONG = "2027-04-15T17:00:00Z";
const pro3: ProPlan = { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 59_000, months: 3, tier: "PRO" };
const pro7: ProPlan = { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19_000, months: 0, days: 7, tier: "PRO" };
const life: ProPlan = { code: "PRO_LIFE", name: "Pro trọn đời", priceVnd: 999_000, months: 0, lifetime: true, tier: "PRO" };
const max3: ProPlan = { code: "MAX_3M", name: "Pro Max 3 tháng", priceVnd: 249_000, months: 3, tier: "MAX", maxDiscount: { kind: "launch", priceVnd: 174_000, percentOff: 30 }, keep: { days: 115, lifetime: false, resumesAt: "2027-03-21T03:00:00Z" } };
const status = (patch: Partial<ProStatus> = {}): ProStatus =>
  ({ tier: "PRO", bypass: false, plans: [pro7, pro3, life, max3], paymentsEnabled: true, maxVisible: true, max: null, lifetime: false, entitlement: { source: "PAYMENT", expiresAt: LONG }, order: null, ...patch }) as ProStatus;
const order = (plan: string, patch: Partial<ProOrder> = {}) => ({ code: "SR1", plan, amountVnd: 59_000, months: 3, status: "PENDING", createdAt: "", expiresAt: "", ...patch }) as ProOrder;

describe("Steer paid Pro members to Max on checkout", () => {
  it("Given paid Pro with more than 30 days left, When checkout opens, Then Max is the primary choice at the full Max price", () => {
    const steer = maxSteer({ status: status(), now: NOW })!;
    expect(steer.mode).toBe("primary");
    expect(steer.upgrade.plan.code).toBe("MAX_3M");
    expect(steer.until).toBe(LONG);
    const text = maxSteerCopy("vi", steer, steer.upgrade.payVnd, 60);
    expect(text.title).toBe("Lên Pro Max 3 tháng, 174.000đ");
    expect(text.why).toBe("Bạn còn Pro tới 15/04/2027. Lên Pro Max: phần Pro còn lại tạm dừng, chạy tiếp khi Max hết; mở thêm 60 câu thực chiến senior, Review PR và lab sự cố, gồm luôn khoá Tự viết một ví điện tử.");
    expect(text.renewal).toBe("Gia hạn Pro (cộng nối tiếp sau 15/04/2027)");
    expect(maxSteerCopy("en", steer, 174_000, 60).renewal).toBe("Renew Pro (added after 04/15/2027)");
  });

  it("Given Max 1 month is the plan on sale in the checkout quote, Then the card offers that one, in the singular in English", () => {
    const max1: ProPlan = { code: "MAX_1M", name: "Pro Max 1 tháng", priceVnd: 99_000, months: 1, tier: "MAX" };
    const steer = maxSteer({ status: status({ plans: [pro3, max1, { ...max3, maxDiscount: undefined }] }), now: NOW, discount: (plan) => (plan.code === "MAX_1M" ? 51 : 0) })!;
    expect(steer.upgrade.plan.code).toBe("MAX_1M");
    expect(maxSteerCopy("vi", steer, 49_000).title).toBe("Lên Pro Max 1 tháng, 49.000đ");
    expect(maxSteerCopy("en", steer, 49_000).title).toBe("Move up to Pro Max for 1 month, 49.000đ");
    expect(maxSteerCopy("en", steer, 49_000).compact).toBe("Or move up to Pro Max for 1 month, 49.000đ.");
  });

  it("Given 30 days or fewer left, Then unchanged (no steer)", () => {
    const end = new Date(NOW + 30 * 86_400_000).toISOString();
    expect(maxSteer({ status: status({ entitlement: { source: "PAYMENT", expiresAt: end } }), now: NOW })).toBeNull();
    expect(maxSteer({ status: status({ entitlement: { source: "PAYMENT", expiresAt: new Date(NOW + 31 * 86_400_000).toISOString() } }), now: NOW })?.mode).toBe("primary");
  });

  it("Given gifted, manual, referral or trial Pro, or a free member, Then unchanged", () => {
    for (const source of ["MANUAL", "INVITE", "REFERRAL"] as const) expect(maxSteer({ status: status({ entitlement: { source, expiresAt: LONG } }), now: NOW })).toBeNull();
    expect(maxSteer({ status: status({ tier: "MEMBER", entitlement: null }), now: NOW })).toBeNull();
  });

  it("Given lifetime Pro (no end date or lifetime flag), Then unchanged", () => {
    expect(maxSteer({ status: status({ lifetime: true }), now: NOW })).toBeNull();
    expect(maxSteer({ status: status({ entitlement: { source: "PAYMENT", expiresAt: null } }), now: NOW })).toBeNull();
  });

  it("Given Max already running, Max hidden, no Max plan or an admin, Then unchanged", () => {
    expect(maxSteer({ status: status({ max: { until: LONG, proAfter: false, proDays: 0, proLifetime: false } }), now: NOW })).toBeNull();
    expect(maxSteer({ status: status({ maxVisible: false }), now: NOW })).toBeNull();
    expect(maxSteer({ status: status({ plans: [pro3] }), now: NOW })).toBeNull();
    expect(maxSteer({ status: status({ bypass: true }), now: NOW })).toBeNull();
  });

  it("Given a ?plan=PRO_* deep link, Then the Pro plan is honoured and Max is only a secondary card", () => {
    expect(maxSteer({ status: status(), now: NOW, requested: "PRO_3M" })?.mode).toBe("secondary");
    expect(maxSteer({ status: status({ order: order("PRO_3M") }), now: NOW, requested: "PRO_3M" })?.mode).toBe("secondary");
    expect(maxSteer({ status: status(), now: NOW, requested: "NOPE" })?.mode).toBe("primary");
  });

  it("Given a Max deep link, a Max order or a claimed order, Then no steer", () => {
    expect(maxSteer({ status: status(), now: NOW, requested: "MAX_3M" })).toBeNull();
    expect(maxSteer({ status: status({ order: order("MAX_3M", { tier: "MAX" }) }), now: NOW })).toBeNull();
    expect(maxSteer({ status: status({ order: order("PRO_3M", { status: "PAID_CLAIMED" }) }), now: NOW })).toBeNull();
  });

  it("Given a Pro plan picked for renewal, Then the new end date stacks after the current one", () => {
    expect(formatProLastDay("vi", renewalEnd(LONG, NOW, pro3)!)).toBe("15/07/2027");
    expect(formatProLastDay("vi", renewalEnd(LONG, NOW, pro7)!)).toBe("22/04/2027");
    expect(renewalEnd(LONG, NOW, max3)).toBeNull();
    expect(renewalEnd(LONG, NOW, life)).toBeNull();
  });

  it("Given an early buyer, who already reads the Max-only questions, Then the pitch does not sell them again", () => {
    const steer = maxSteer({ status: status(), now: NOW })!;
    expect(maxSteerCopy("vi", steer, 174_000, 0).why).not.toMatch(/câu/);
    expect(maxSteerCopy("en", steer, 174_000, 0).why).not.toMatch(/questions/);
  });
});
