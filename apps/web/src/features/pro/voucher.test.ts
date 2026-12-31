import { describe, expect, it } from "vitest";
import { proStrings } from "./strings";
import type { ProPlan } from "./types";
import { codeElsewhere, showsCodeError, voucherForPlan, autoVoucher, isVoucherError, normalizeVoucher, orderNote, percentOff, planPrice, voucherCheckError, type VoucherQuote } from "./voucher";

const plan3: ProPlan = { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 79000, months: 3, promo: { priceVnd: 49000, remaining: 10, endsAt: null } };
const plan12: ProPlan = { code: "PRO_12M", name: "Pro 12 tháng", priceVnd: 199000, months: 12, promo: null };
const quote: VoucherQuote = {
  code: "TET20",
  plans: [
    { plan: "PRO_3M", regularVnd: 79000, promoVnd: 49000, voucherVnd: 63000, finalVnd: 49000, applied: "promo", error: null },
    { plan: "PRO_12M", regularVnd: 199000, promoVnd: null, voucherVnd: 159000, finalVnd: 159000, applied: "voucher", error: null },
  ],
};

describe("voucher code input", () => {
  it("Given a code typed with spaces and lower case, Then it is normalized", () => {
    expect(normalizeVoucher(" tet 20 ")).toBe("TET20");
  });

  it("Given a code that is too short, too long or has symbols, Then it is rejected before asking the API", () => {
    expect(normalizeVoucher("AB1")).toBeNull();
    expect(normalizeVoucher("A".repeat(17))).toBeNull();
    expect(normalizeVoucher("TET-20")).toBeNull();
    expect(normalizeVoucher(null)).toBeNull();
  });

  it("Given API error codes, Then only the four voucher errors are recognized", () => {
    expect(isVoucherError("voucher_expired")).toBe(true);
    expect(isVoucherError("invalid_input")).toBe(false);
  });

  it("Given a 429 after too many checks, Then the rate-limit message is used; unknown errors read as invalid", () => {
    expect(voucherCheckError("rate_limited")).toBe("rate_limited");
    expect(voucherCheckError("voucher_used_up")).toBe("voucher_used_up");
    expect(voucherCheckError("not_found")).toBe("voucher_invalid");
    expect(voucherCheckError(undefined)).toBe("voucher_invalid");
  });
});

describe("plan price with a voucher", () => {
  it("Given no quote, Then the promo price applies as before", () => {
    expect(planPrice(plan3)).toMatchObject({ price: 49000, regular: 79000, applied: "promo" });
    expect(planPrice(plan12)).toMatchObject({ price: 199000, applied: "none" });
  });

  it("Given a promo cheaper than the voucher, Then the promo price shows (no stacking)", () => {
    expect(planPrice(plan3, quote)).toMatchObject({ price: 49000, applied: "promo" });
  });

  it("Given a voucher on a plan without promo, Then the voucher price shows", () => {
    expect(planPrice(plan12, quote)).toMatchObject({ price: 159000, regular: 199000, applied: "voucher" });
  });

  it("Given a plan the voucher does not cover, Then the error is carried for that plan", () => {
    const only3: VoucherQuote = { code: "X3MO", plans: [{ plan: "PRO_12M", regularVnd: 199000, promoVnd: null, voucherVnd: null, finalVnd: 199000, applied: "none", error: "voucher_plan" }] };
    expect(planPrice(plan12, only3)).toMatchObject({ price: 199000, applied: "none", error: "voucher_plan" });
  });

  it("Given prices, Then the percentage off is rounded", () => {
    expect(percentOff(63000, 79000)).toBe(20);
    expect(percentOff(79000, 79000)).toBe(0);
  });
});

describe("order note", () => {
  it("Given an order paid with a voucher, Then it names the code and the discount", () => {
    expect(orderNote({ amountVnd: 159000, regularPriceVnd: 199000, voucherCode: "TET20", discount: "voucher" }, "TET20")).toEqual({ kind: "voucher", code: "TET20", percent: 20 });
  });

  it("Given a promo won over the typed code, Then it says the promo price was better", () => {
    expect(orderNote({ amountVnd: 49000, regularPriceVnd: 79000, promo: true, voucherCode: null, discount: "promo" }, "TET20")).toEqual({ kind: "promoBetter", code: "TET20" });
  });

  it("Given an old API order without discount fields, Then promo or nothing", () => {
    expect(orderNote({ amountVnd: 49000, regularPriceVnd: 79000, promo: true })).toEqual({ kind: "promo" });
    expect(orderNote({ amountVnd: 79000, regularPriceVnd: 79000, promo: false })).toBeNull();
  });
});

describe("autoVoucher", () => {
  it("điền PRO59K tới hết 23:59 20/12, NOEL69K từ 00:00 21/12 tới hết 23:59 27/12 (giờ Việt Nam), ngoài khung thì không", () => {
    expect(autoVoucher(Date.parse("2026-12-20T23:59:00+07:00"))).toBe("PRO59K");
    expect(autoVoucher(Date.parse("2026-12-21T00:00:00+07:00"))).toBe("NOEL69K");
    expect(autoVoucher(Date.parse("2026-12-27T23:59:00+07:00"))).toBe("NOEL69K");
    expect(autoVoucher(Date.parse("2026-12-28T00:00:00+07:00"))).toBeNull();
    expect(autoVoucher(Date.parse("2026-12-13T23:59:00+07:00"))).toBeNull();
  });

  it("điền NAMMOI2027 từ 00:00 01/01 tới hết 23:59 10/01/2027 (giờ Việt Nam), ngoài khung thì không", () => {
    expect(autoVoucher(Date.parse("2026-12-31T23:59:59+07:00"))).toBeNull();
    expect(autoVoucher(Date.parse("2027-01-01T00:00:00+07:00"))).toBe("NAMMOI2027");
    expect(autoVoucher(Date.parse("2027-01-10T23:59:00+07:00"))).toBe("NAMMOI2027");
    expect(autoVoucher(Date.parse("2027-01-11T00:00:00+07:00"))).toBeNull();
  });
});

describe("Given a code filled in for one plan", () => {
  const line = { regularVnd: 109000, promoVnd: null, voucherVnd: null, finalVnd: 59000, applied: "voucher" as const, error: null };
  const quote = { code: "NOEL69K", plans: [{ ...line, plan: "PRO_3M" }, { ...line, plan: "MAX_3M", applied: "none" as const, error: "voucher_plan" as const }] };

  it("When the plan is covered, Then the order carries the code", () => {
    expect(voucherForPlan(quote, "PRO_3M")).toBe("NOEL69K");
  });

  it("When the buyer picks another plan, Then the order goes without the code instead of being refused", () => {
    expect(voucherForPlan(quote, "MAX_3M")).toBeUndefined();
    expect(voucherForPlan(null, "MAX_3M")).toBeUndefined();
  });
});

describe("Given a percentage code for several plans", () => {
  const line = (plan: string, regularVnd: number, finalVnd: number) => ({ plan, regularVnd, promoVnd: null, voucherVnd: finalVnd, finalVnd, applied: "voucher" as const, error: null });
  const newYear: VoucherQuote = {
    code: "NAMMOI2027",
    plans: [line("PRO_3M", 149_000, 119_000), line("MAX_1M", 149_000, 119_000), line("MAX_3M", 349_000, 279_000), line("MAX_12M", 899_000, 719_000), { ...line("PRO_12M", 349_000, 349_000), voucherVnd: null, applied: "none", error: "voucher_plan" }],
  };

  it.each(["PRO_3M", "MAX_1M", "MAX_3M", "MAX_12M"])("When %s is picked, Then the order carries the code and the page says 20%%", (code) => {
    const plan = newYear.plans.find((item) => item.plan === code)!;
    const shown = planPrice({ code, name: code, priceVnd: plan.regularVnd, months: 1, promo: null }, newYear);
    expect(shown).toMatchObject({ price: plan.finalVnd, applied: "voucher" });
    expect(percentOff(shown.price, shown.regular)).toBe(20);
    expect(voucherForPlan(newYear, code)).toBe("NAMMOI2027");
    expect(codeElsewhere(newYear, code)).toBeNull();
  });

  it("When Pro 12 months is picked, Then the order goes without the code at the list price", () => {
    expect(voucherForPlan(newYear, "PRO_12M")).toBeUndefined();
    expect(planPrice({ code: "PRO_12M", name: "", priceVnd: 349_000, months: 12, promo: null }, newYear).price).toBe(349_000);
    expect(showsCodeError(newYear, "voucher_plan", Date.parse("2027-01-05T10:00:00+07:00"))).toBe(false);
  });
});

describe("Given a plan the code does not cover", () => {
  const during = Date.parse("2026-12-23T10:00:00+07:00");
  it("When the page filled the code in, Then no note says the code does not apply", () => {
    expect(showsCodeError({ code: "NOEL69K", plans: [] }, "voucher_plan", during)).toBe(false);
  });
  it("When the buyer typed the code, Then the note is shown", () => {
    expect(showsCodeError({ code: "TET20", plans: [] }, "voucher_plan", during)).toBe(true);
    expect(showsCodeError({ code: "TET20", plans: [] }, null, during)).toBe(false);
  });
});

describe("Given a code in the box and a picked plan", () => {
  const line = { regularVnd: 109_000, promoVnd: null, voucherVnd: null, finalVnd: 59_000, applied: "voucher" as const, error: null };
  const other = { ...line, error: "voucher_plan" as const };
  // 24/12/2026: the box said "NOEL69K is valid, prices include it" while Max 1 month was 49.000đ thanks to another, automatic code.
  const noel: VoucherQuote = {
    code: "NOEL69K",
    plans: [{ ...line, plan: "PRO_3M" }, { ...other, plan: "MAX_1M", regularVnd: 99_000, finalVnd: 49_000 }, { ...other, plan: "PRO_12M", regularVnd: 199_000, finalVnd: 199_000, applied: "none" }],
  };

  it("When the code covers the plan, Then the usual line stands", () => {
    expect(codeElsewhere(noel, "PRO_3M")).toBeNull();
    expect(codeElsewhere(null, "PRO_3M")).toBeNull();
    expect(codeElsewhere(noel, null)).toBeNull();
  });

  it("When the plan is discounted by something else, Then the line names the plan the code is for and says no code is needed", () => {
    expect(codeElsewhere(noel, "MAX_1M")).toEqual({ plans: ["PRO_3M"], isDiscounted: true });
    expect(proStrings("vi").checkout.voucher.elsewhere("NOEL69K", "Pro 3 tháng", true)).toBe("Mã NOEL69K dùng cho Pro 3 tháng. Gói đang chọn đã giảm sẵn, không cần mã.");
    expect(proStrings("en").checkout.voucher.elsewhere("NOEL69K", "Pro 3 months", true)).toBe("Code NOEL69K is for Pro 3 months. The plan you picked is already discounted, no code needed.");
  });

  it("When the plan has no discount, or never takes codes (the combo), Then it says the code is not used", () => {
    expect(codeElsewhere(noel, "PRO_12M")).toEqual({ plans: ["PRO_3M"], isDiscounted: false });
    expect(codeElsewhere(noel, "COMBO_3M_NB_ALL")).toEqual({ plans: ["PRO_3M"], isDiscounted: false });
    expect(proStrings("vi").checkout.voucher.elsewhere("NOEL69K", "Pro 3 tháng", false)).toBe("Mã NOEL69K dùng cho Pro 3 tháng. Gói đang chọn không dùng mã này.");
    expect(proStrings("vi").checkout.voucher.elsewhere("TET20", "", false)).toBe("Mã TET20 không dùng cho gói đang chọn.");
  });
});
