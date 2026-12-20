import { describe, expect, it } from "vitest";
import { cheaperFallback, fallbackCopy } from "./checkout-fallback";
import type { ProOrder, ProPlan } from "./types";
import type { VoucherQuote } from "./voucher";

const NOW = Date.parse("2026-12-20T10:00:00Z");
const pro7d: ProPlan = { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19_000, months: 0, days: 7 };
const pro1m: ProPlan = { code: "PRO_1M", name: "Pro 1 tháng", priceVnd: 39_000, months: 1 };
const pro3m: ProPlan = { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 79_000, months: 3, promo: { priceVnd: 69_000, remaining: 10 } };
const max3m: ProPlan = { code: "MAX_3M", name: "Max 3 tháng", priceVnd: 249_000, months: 3, tier: "MAX" };
const plans = [max3m, pro3m, pro1m, pro7d];
const order = (plan: string, amountVnd: number, status: ProOrder["status"] = "PENDING") => ({ plan, amountVnd, status });
const voucher = (finalVnd: number): VoucherQuote => ({ code: "TET20", plans: [{ plan: "PRO_3M", regularVnd: 79_000, promoVnd: null, voucherVnd: finalVnd, finalVnd, applied: "voucher", error: null }] });

describe("cheaper plan on the QR step", () => {
  it("Given an order of 99k or more, Then Pro 3 months at its live (promo) price, with Pro 7 days as the second option", () => {
    expect(cheaperFallback({ order: order("NB_ALL", 99_000), plans, now: NOW })).toEqual({
      primary: { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 69_000 },
      secondary: { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19_000 },
    });
  });

  it("Given a running voucher, Then the voucher price the API quoted, never a hardcoded one", () => {
    expect(cheaperFallback({ order: order("MAX_3M", 249_000), plans, quote: voucher(59_000), now: NOW })?.primary.priceVnd).toBe(59_000);
  });

  it("Given an order under 99k, Then nothing", () => {
    expect(cheaperFallback({ order: order("PRO_3M", 69_000), plans, now: NOW })).toBeNull();
    expect(cheaperFallback({ order: order("PRO_1M", 98_999), plans, now: NOW })).toBeNull();
  });

  it("Given the member already has Pro (running or lifetime) or is an admin, Then nothing", () => {
    const base = { order: order("MAX_3M", 249_000), plans, now: NOW };
    expect(cheaperFallback({ ...base, entitlement: { source: "PAYMENT", expiresAt: "2027-01-31T17:00:00Z" } })).toBeNull();
    expect(cheaperFallback({ ...base, entitlement: { source: "MANUAL", expiresAt: null } })).toBeNull();
    expect(cheaperFallback({ ...base, lifetime: true })).toBeNull();
    expect(cheaperFallback({ ...base, bypass: true })).toBeNull();
  });

  it("Given Pro that already ran out, Then the suggestion shows again", () => {
    expect(cheaperFallback({ order: order("MAX_3M", 249_000), plans, entitlement: { source: "PAYMENT", expiresAt: "2026-12-01T17:00:00Z" }, now: NOW })?.primary.code).toBe("PRO_3M");
  });

  it("Given Pro 3 months is not on sale, Then Pro 1 month; with neither, Then nothing", () => {
    expect(cheaperFallback({ order: order("NB_ALL", 99_000), plans: [pro1m, pro7d], now: NOW })?.primary.code).toBe("PRO_1M");
    expect(cheaperFallback({ order: order("NB_ALL", 99_000), plans: [pro7d, max3m], now: NOW })).toBeNull();
  });

  it("Given no open order, a claimed order or no cheaper plan, Then nothing", () => {
    expect(cheaperFallback({ order: null, plans, now: NOW })).toBeNull();
    expect(cheaperFallback({ order: order("MAX_3M", 249_000, "PAID_CLAIMED"), plans, now: NOW })).toBeNull();
    const pricey: ProPlan = { ...pro3m, priceVnd: 120_000, promo: null };
    expect(cheaperFallback({ order: order("NB_ALL", 99_000), plans: [pricey], now: NOW })).toBeNull();
  });

  it("Given Pro 7 days is not on sale, Then only the main suggestion", () => {
    expect(cheaperFallback({ order: order("NB_ALL", 99_000), plans: [pro3m], now: NOW })).toEqual({ primary: { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 69_000 }, secondary: null });
  });

  it("Copy is short, sentence case, with no exclamation mark, in both languages", () => {
    const fallback = cheaperFallback({ order: order("NB_ALL", 99_000), plans, now: NOW })!;
    expect(fallbackCopy("vi", fallback)).toEqual({ title: "Cần gói nhẹ hơn? Pro 3 tháng đang 69.000đ.", body: "Đổi gói thì mã QR cập nhật ngay, đơn hiện tại tự huỷ.", action: "Đổi sang Pro 3 tháng", secondary: "Hoặc Pro 7 ngày, 19.000đ" });
    expect(fallbackCopy("en", fallback).title).toBe("Want something lighter? Pro 3 tháng is 69.000đ.");
    for (const locale of ["vi", "en"] as const) expect(Object.values(fallbackCopy(locale, fallback)).join(" ")).not.toContain("!");
  });
});
