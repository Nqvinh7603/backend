import { describe, expect, it } from "vitest";
import type { SiteBanner } from "@/features/banner/banner";
import { withDeals } from "./auto-deal";
import { bannerOffers, offerDeal, offerFor } from "./banner-offer";
import type { ProPlan } from "./types";

const banner = (link: string | null, more: Partial<SiteBanner> = {}): SiteBanner => ({ id: 1, textVi: "x", textEn: "x", link, startsAt: "2026-01-01T00:00:00Z", endsAt: "2026-01-10T00:00:00Z", audiences: ["PRO"], ...more });
const [offer] = bannerOffers([banner("/me/pro/?plan=MAX_1M&voucher=TESTMAX")]);
const quote = (more = {}) => ({ code: "TESTMAX", plans: [{ plan: "MAX_1M", regularVnd: 99_000, promoVnd: null, voucherVnd: 49_000, finalVnd: 49_000, applied: "voucher" as const, error: null, ...more }] });
const NOW = Date.parse("2026-01-05T00:00:00Z");

describe("ưu đãi theo mã của banner", () => {
  it("chỉ nhận link trong site có cả gói và mã", () => {
    expect(offer).toMatchObject({ code: "TESTMAX", planCode: "MAX_1M" });
    expect(bannerOffers([banner("/me/pro/?voucher=TESTMAX"), banner("/pro/?plan=MAX_1M"), banner("//evil.test/?plan=MAX_1M&voucher=TESTMAX"), banner(null)])).toEqual([]);
  });

  it("chỉ hiện cho đối tượng của banner và trong khung giờ", () => {
    expect(offerFor([offer], "PRO", NOW)).toBe(offer);
    for (const audience of ["GUEST", "FREE", "MAX"] as const) expect(offerFor([offer], audience, NOW)).toBeNull();
    expect(offerFor([offer], "PRO", Date.parse("2026-01-10T00:00:00Z"))).toBeNull();
    expect(offerFor([offer], "PRO", Date.parse("2025-12-31T00:00:00Z"))).toBeNull();
  });

  it("lấy giá từ báo giá của API, bỏ mã không áp được", () => {
    expect(offerDeal(offer, quote())).toEqual({ planCode: "MAX_1M", priceVnd: 49_000, endsAt: "2026-01-10T00:00:00Z", code: "TESTMAX" });
    expect(offerDeal(offer, quote({ error: "voucher_plan" }))).toBeNull();
    expect(offerDeal(offer, quote({ applied: "none", finalVnd: 99_000 }))).toBeNull();
    expect(offerDeal(offer, { code: "TESTMAX", plans: [] })).toBeNull();
  });

  it("hai ưu đãi cùng gói: lấy giá thấp hơn", () => {
    const plan = { code: "MAX_1M", name: "Max", priceVnd: 99_000, months: 1, promo: null, tier: "MAX" } as ProPlan;
    const [priced] = withDeals([plan], [{ planCode: "MAX_1M", priceVnd: 79_000, endsAt: null }, { planCode: "MAX_1M", priceVnd: 49_000, endsAt: null, code: "TESTMAX" }]);
    expect(priced.deal).toMatchObject({ priceVnd: 49_000, code: "TESTMAX" });
  });
});
