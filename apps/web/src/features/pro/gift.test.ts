import { describe, expect, it } from "vitest";
import { giftError, giftFromSearch, giftProgress, isFreshUnlock, isGiftCode, normalizeGiftCode } from "./gift";

describe("gift code prefill and input", () => {
  it("Given ?gift= in the link, When the page opens, Then the box is prefilled with the clean code", () => {
    expect(giftFromSearch("?gift=threads20")).toBe("THREADS20");
    expect(giftFromSearch("?plan=PRO_3M&gift=%20Threads-20.%20")).toBe("THREADS20");
  });

  it("Given no ?gift=, Then nothing is prefilled", () => {
    expect(giftFromSearch("")).toBe("");
    expect(giftFromSearch("?voucher=TET20")).toBe("");
  });

  it("Given a pasted code with spaces or punctuation, Then only A–Z and 0–9 stay, max 20", () => {
    expect(normalizeGiftCode(" thr eads 20! ")).toBe("THREADS20");
    expect(normalizeGiftCode("A".repeat(30))).toHaveLength(20);
    expect(normalizeGiftCode(null)).toBe("");
  });

  it("accepts 4–20 characters only", () => {
    expect(isGiftCode("ABC")).toBe(false);
    expect(isGiftCode("ABCD")).toBe(true);
    expect(isGiftCode("A".repeat(21))).toBe(false);
  });
});

describe("gift errors", () => {
  it("maps every API error code to its message key, anything else to unknown", () => {
    expect(giftError("gift_not_found")).toBe("notFound");
    expect(giftError("gift_expired")).toBe("expired");
    expect(giftError("gift_used_up")).toBe("usedUp");
    expect(giftError("gift_already_used")).toBe("alreadyUsed");
    expect(giftError("gift_new_members_only")).toBe("membersOnly");
    expect(giftError("gift_hold_expired")).toBe("holdExpired");
    expect(giftError("rate_limited")).toBe("rateLimited");
    expect(giftError("boom")).toBe("unknown");
    expect(giftError(undefined)).toBe("unknown");
  });
});

describe("reserved progress", () => {
  it("Given 2 of 5 learned, Then 3 left and 40%", () => {
    expect(giftProgress({ needed: 5, learned: 2 })).toEqual({ left: 3, percent: 40 });
  });

  it("clamps learned to the threshold and handles an instant code", () => {
    expect(giftProgress({ needed: 5, learned: 9 })).toEqual({ left: 0, percent: 100 });
    expect(giftProgress({ needed: 0, learned: 0 })).toEqual({ left: 0, percent: 100 });
  });
});

describe("unlocked card", () => {
  it("shows for 7 days after the unlock only", () => {
    const now = Date.parse("2026-12-20T00:00:00Z");
    expect(isFreshUnlock({ status: "unlocked", unlockedAt: "2026-12-14T00:00:00Z", redeemedAt: "2026-12-13T00:00:00Z" }, now)).toBe(true);
    expect(isFreshUnlock({ status: "unlocked", unlockedAt: "2026-12-12T00:00:00Z", redeemedAt: "2026-12-11T00:00:00Z" }, now)).toBe(false);
    expect(isFreshUnlock({ status: "reserved", unlockedAt: null, redeemedAt: "2026-12-19T00:00:00Z" }, now)).toBe(false);
  });
});
