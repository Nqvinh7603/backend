import { describe, expect, it } from "vitest";
import { canSubmitConfirm, isBankRefValid, lacksBankFeed, normalizeBankRef } from "./confirm-order";

describe("admin manual confirm: the bank reference gates the Confirm button", () => {
  it("given an empty, blank or too short reference, then Confirm stays disabled", () => {
    expect(canSubmitConfirm("", false)).toBe(false);
    expect(canSubmitConfirm("     ", false)).toBe(false);
    expect(canSubmitConfirm(" FT1 ", false)).toBe(false);
  });
  it("given 4 to 100 characters after trimming, then Confirm is enabled and the trimmed value is sent", () => {
    expect(canSubmitConfirm("FT26", false)).toBe(true);
    expect(canSubmitConfirm("  FT26342ABCD  ", false)).toBe(true);
    expect(normalizeBankRef("  FT26342ABCD  ")).toBe("FT26342ABCD");
    expect(isBankRefValid("x".repeat(100))).toBe(true);
  });
  it("given more than 100 characters, then it is refused like the API does", () => {
    expect(isBankRefValid("x".repeat(101))).toBe(false);
  });
  it("given a request in flight, then Confirm is disabled even with a valid reference", () => {
    expect(canSubmitConfirm("FT26342ABCD", true)).toBe(false);
  });
});

describe("lacksBankFeed (\"SePay: chưa có tiền\" next to the badge)", () => {
  it("given an open or claimed order without provider_ref, then the hint shows", () => {
    expect(lacksBankFeed({ status: "PAID_CLAIMED", providerRef: null })).toBe(true);
    expect(lacksBankFeed({ status: "PENDING" })).toBe(true);
  });
  it("given SePay already matched it or the order is closed, then no hint", () => {
    expect(lacksBankFeed({ status: "PAID_CLAIMED", providerRef: "92704" })).toBe(false);
    expect(lacksBankFeed({ status: "CONFIRMED", providerRef: null })).toBe(false);
    expect(lacksBankFeed({ status: "CANCELLED", providerRef: null })).toBe(false);
  });
});
