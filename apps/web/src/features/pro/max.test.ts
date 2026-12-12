import { describe, expect, it } from "vitest";
import { shouldAutoCreate } from "./checkout-flow";
import { accessLink, accessNote, canWork, featureAccessPath, guestTrialNote, spendsTrial, type FeatureAccess } from "./entitlements";
import { creditBreakdown, creditLine, defaultPlan, discountLine, keepLine, maxPlansOnly, maxStatusLines } from "./max";
import { cheapestPlan, effectivePrice, proPlansOnly, type ProPlan, type ProStatus } from "./types";
import { orderNote, planPrice, type VoucherQuote } from "./voucher";

const pro3: ProPlan = { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109000, months: 3, tier: "PRO" };
const max1: ProPlan = { code: "MAX_1M", name: "Max 1 tháng", priceVnd: 99000, months: 1, tier: "MAX" };
const max3: ProPlan = { code: "MAX_3M", name: "Max 3 tháng", priceVnd: 249000, months: 3, tier: "MAX" };

describe("Max plans never leak into Pro-only places", () => {
  it("given Pro and Max plans, then the Pro paywall and cheapest Pro plan ignore Max", () => {
    expect(proPlansOnly([pro3, max1]).map((plan) => plan.code)).toEqual(["PRO_3M"]);
    expect(maxPlansOnly([pro3, max1]).map((plan) => plan.code)).toEqual(["MAX_1M"]);
    expect(cheapestPlan([pro3, max1]).code).toBe("PRO_3M");
  });
  it("given a plan without a tier (older API), then it is Pro", () => {
    expect(proPlansOnly([{ ...pro3, tier: undefined }])).toHaveLength(1);
  });
});

describe("Max price without a code (launch offer or lifetime -20%)", () => {
  const launch = { ...max1, maxDiscount: { kind: "launch" as const, priceVnd: 69000, percentOff: 30, endsAt: "2026-12-16T05:00:00Z" } };
  it("given the launch offer, then the shown price is the discounted one, labelled with the real end time", () => {
    expect(effectivePrice(launch).price).toBe(69000);
    expect(discountLine("vi", launch.maxDiscount)).toBe("Ưu đãi ra mắt -30%, đến 12:00 16/12/2026");
  });
  it("given a lifetime member, then -20% is named as such", () => {
    expect(discountLine("vi", { kind: "lifetime", priceVnd: 199000, percentOff: 20 })).toBe("Giảm 20% cho người có Pro trọn đời");
    expect(discountLine("en", { kind: "lifetime", priceVnd: 199000, percentOff: 20 })).toBe("20% off for Lifetime Pro members");
  });
  it("given a typed voucher worse than the launch offer, then the lower one shows (never stacked)", () => {
    const quote: VoucherQuote = { code: "TET10", plans: [{ plan: "MAX_1M", regularVnd: 99000, promoVnd: null, voucherVnd: 89000, finalVnd: 89000, applied: "voucher", error: null }] };
    expect(planPrice(launch, quote).price).toBe(69000);
  });
  it("given a Max order priced with the lifetime discount, then the order note says so", () => {
    expect(orderNote({ amountVnd: 199000, regularPriceVnd: 249000, discount: "lifetime" })).toEqual({ kind: "lifetime", percent: 20 });
  });
});

describe("Pro kept while Max runs", () => {
  it("given 50 Pro days, then the line names the days and the resume date (Vietnam time)", () => {
    expect(keepLine("vi", { days: 50, lifetime: false, resumesAt: "2027-01-08T17:30:00Z" })).toBe("Pro còn 50 ngày của bạn được giữ, chạy tiếp từ 09/01/2027.");
  });
  it("given lifetime Pro, then it is kept as lifetime", () => {
    expect(keepLine("en", { days: 0, lifetime: true, resumesAt: "2027-01-08T05:00:00Z" })).toBe("Your lifetime Pro is kept and resumes on 01/08/2027.");
  });
  it("given no Pro, then nothing", () => {
    expect(keepLine("vi", null)).toBeNull();
  });
  it("given Max with frozen Pro, then the header says Max until X then Pro N days until Y", () => {
    const max = { until: "2027-01-09T00:00:00Z", proAfter: true, proDays: 50, proUntil: "2027-02-28T00:00:00Z", proLifetime: false };
    expect(maxStatusLines("vi", max)).toEqual(["Pro Max đến hết ngày 09/01/2027.", "Sau đó Pro thêm 50 ngày, đến hết ngày 28/02/2027."]);
    expect(maxStatusLines("vi", null)).toEqual([]);
  });
});

describe("checkout for lifetime Pro members", () => {
  const status = { paymentsEnabled: true, bypass: false, lifetime: true, order: null, plans: [pro3, max1, max3] } as Pick<ProStatus, "paymentsEnabled" | "bypass" | "lifetime" | "order" | "plans">;
  it("given lifetime Pro, then the default plan is Max and a Max order is created by itself", () => {
    expect(defaultPlan(status.plans, "PRO_3M", true)).toBe("MAX_1M");
    expect(shouldAutoCreate(status, "MAX_1M")).toBe(true);
  });
  it("given lifetime Pro, then a Pro plan is still never ordered", () => {
    expect(shouldAutoCreate(status, "PRO_3M")).toBe(false);
  });
  it("given a regular member, then the popular Pro plan stays the default", () => {
    expect(defaultPlan(status.plans, "PRO_3M", false)).toBe("PRO_3M");
  });
});

describe("feature access helper (Entitlements.canUse on the web)", () => {
  const access = (patch: Partial<FeatureAccess>): FeatureAccess => ({ allowed: true, readOnly: false, reason: "TRIAL", trialsUsed: 0, trialsLimit: 1, trialsLeft: 1, ...patch });
  it("builds the API path with the item encoded", () => {
    expect(featureAccessPath("review-pr", "product-cache-redis")).toBe("/pro/features/review-pr?item=product-cache-redis");
  });
  it("given a trial left, then starting spends one and the note says how many are left", () => {
    expect(spendsTrial(access({}))).toBe(true);
    expect(accessNote("vi", access({}))).toBe("Bắt đầu sẽ dùng 1 lượt thử (còn 1/1).");
  });
  it("given Max ended, then the item is read-only", () => {
    const past = access({ reason: "PAST_MAX", readOnly: true, trialsLeft: 0, trialsUsed: 1 });
    expect(canWork(past)).toBe(false);
    expect(accessNote("en", past)).toContain("review your work");
  });
  const freeLocked = access({ allowed: false, reason: "LOCKED", trialsUsed: 1, trialsLimit: 1, trialsLeft: 0 });
  const proLocked = access({ allowed: false, reason: "LOCKED", trialsUsed: 3, trialsLimit: 3, trialsLeft: 0 });
  it("given a free member out of trials before Max launches, when the note is drawn, then it invites to Pro with a link to /me/pro", () => {
    expect(accessNote("vi", freeLocked)).toBe("Bạn đã dùng hết lượt thử. Lên Pro để có 3 lượt mỗi loại.");
    expect(accessNote("en", freeLocked)).toBe("You used your free trial. Get Pro for 3 trials of each kind.");
    expect(accessLink("vi", freeLocked)).toEqual({ href: "/me/pro/", label: "Lên Pro" });
  });
  it("given a Pro member out of trials before Max launches, when the note is drawn, then Max is coming soon and nothing to buy", () => {
    expect(accessNote("vi", proLocked)).toBe("Bạn đã dùng hết 3 lượt thử của Pro. Pro Max (mở mọi bài) sắp ra mắt.");
    expect(accessNote("en", proLocked)).toBe("You used all 3 Pro trials. Pro Max (every item) is coming soon.");
    expect(accessLink("vi", proLocked)).toBeNull();
  });
  it("given Max launched, when anyone is out of trials, then the note and link open Pro Max", () => {
    expect(accessNote("vi", freeLocked, true)).toBe("Bạn đã dùng hết 1 lượt thử. Mở Pro Max để làm mọi bài.");
    expect(accessLink("en", proLocked, true)).toEqual({ href: "/me/pro/", label: "Get Pro Max" });
  });
  it("given a guest, then the note invites to sign in for 1 free item", () => {
    expect(guestTrialNote("vi")).toBe("Đăng nhập để thử miễn phí 1 bài");
    expect(guestTrialNote("en")).toBe("Sign in to try 1 item free");
  });
  it("given an allowed item, then no upgrade link", () => {
    expect(accessLink("vi", access({}))).toBeNull();
  });
  it("given no trial left and Max launched, then locked with the Max note; projects say Max only", () => {
    expect(accessNote("vi", proLocked, true)).toBe("Bạn đã dùng hết 3 lượt thử. Mở Pro Max để làm mọi bài.");
    expect(accessNote("vi", access({ allowed: false, reason: "LOCKED", trialsLimit: 0, trialsLeft: 0 }))).toBe("Phần này dành cho Pro Max.");
    expect(accessNote("vi", access({ reason: "MAX" }))).toBeNull();
  });
});

describe("Max upgrade credit (12/12/2026): paid Pro left comes off the Max price", () => {
  const credit = { days: 80, valueVnd: 70222, priceVnd: 174000, usedVnd: 70222, payVnd: 103778, forfeitedVnd: 0 };
  it("given paid Pro worth 70.222đ and Max at 174.000đ after the launch offer, then the member pays 103.778đ", () => {
    expect(creditBreakdown(credit, 174000)).toEqual({ price: 174000, days: 80, used: 70222, pay: 103778, forfeited: 0, combo: false });
    expect(creditLine("vi", creditBreakdown(credit, 174000))).toBe("Giá Max 174.000đ → trừ Pro còn lại 80 ngày (−70.222đ) → Bạn trả 103.778đ.");
    expect(creditLine("en", creditBreakdown(credit, 174000))).toBe("Max price 174.000đ → minus your remaining Pro, 80 days (−70.222đ) → You pay 103.778đ.");
  });
  it("given a credit above the price, then the price floors at 1.000đ and the rest is not refunded", () => {
    expect(creditBreakdown(credit, 50000)).toEqual({ price: 50000, days: 80, used: 49000, pay: 1000, forfeited: 21222, combo: false });
    expect(creditLine("vi", creditBreakdown(credit, 50000))).toBe("Giá Max 50.000đ → trừ Pro còn lại 80 ngày (−49.000đ) → Bạn trả 1.000đ. Phần dư không hoàn.");
  });
  it("given the credit comes from a Pro + notebooks combo, then the line says only its Pro part is taken off", () => {
    const combo = { ...credit, valueVnd: 83379, usedVnd: 83379, payVnd: 90621, combo: true };
    expect(creditLine("vi", creditBreakdown(combo, 174000))).toBe("Giá Max 174.000đ → trừ phần Pro trong combo còn lại 80 ngày (−83.379đ) → Bạn trả 90.621đ.");
    expect(creditLine("en", creditBreakdown(combo, 174000))).toBe("Max price 174.000đ → minus the Pro part of your combo left, 80 days (−83.379đ) → You pay 90.621đ.");
  });
  it("given no credit (gifted or lifetime Pro, older API), then no line", () => {
    expect(creditBreakdown(null, 99000)).toBeNull();
    expect(creditBreakdown(undefined, 99000)).toBeNull();
    expect(creditLine("vi", creditBreakdown({ ...credit, valueVnd: 0, days: 0 }, 99000))).toBeNull();
  });
});
