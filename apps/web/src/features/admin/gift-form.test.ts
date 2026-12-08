import { describe, expect, it } from "vitest";
import { EMPTY_GIFT, giftBody, giftLink, giftState, paidRate } from "./gift-form";

const draft = (patch: Partial<typeof EMPTY_GIFT>) => ({ ...EMPTY_GIFT, code: "threads20", maxRedemptions: "50", ...patch });

describe("gift code form", () => {
  it("Given a valid draft, Then the body is normalized with defaults 30 days and 5 cards", () => {
    expect(giftBody(draft({ campaign: " Threads 13/12 ", validUntil: "2026-12-20" }))).toEqual({
      body: { code: "THREADS20", days: 30, maxRedemptions: 50, unlockAfterCards: 5, newMembersOnly: true, campaign: "Threads 13/12", validUntil: "2026-12-20T23:59:59+07:00" },
    });
  });

  it("Given bad fields, Then the matching error", () => {
    expect(giftBody(draft({ code: "AB" }))).toEqual({ error: "code" });
    expect(giftBody(draft({ code: "A".repeat(21) }))).toEqual({ error: "code" });
    expect(giftBody(draft({ days: "0" }))).toEqual({ error: "days" });
    expect(giftBody(draft({ maxRedemptions: "" }))).toEqual({ error: "max" });
    expect(giftBody(draft({ unlockAfterCards: "-1" }))).toEqual({ error: "unlock" });
    expect(giftBody(draft({ validFrom: "2026-12-20", validUntil: "2026-12-13" }))).toEqual({ error: "window" });
  });

  it("allows an instant code (0 cards) open to existing members", () => {
    expect(giftBody(draft({ unlockAfterCards: "0", newMembersOnly: false }))).toMatchObject({ body: { unlockAfterCards: 0, newMembersOnly: false } });
  });
});

describe("gift code row", () => {
  const now = Date.parse("2026-12-13T00:00:00Z");
  it("reads the state in priority order", () => {
    expect(giftState({ active: false, validFrom: null, validUntil: null, slotsLeft: 3 }, now)).toBe("off");
    expect(giftState({ active: true, validFrom: null, validUntil: "2026-12-12T00:00:00Z", slotsLeft: 3 }, now)).toBe("expired");
    expect(giftState({ active: true, validFrom: null, validUntil: null, slotsLeft: 0 }, now)).toBe("full");
    expect(giftState({ active: true, validFrom: "2026-12-14T00:00:00Z", validUntil: null, slotsLeft: 3 }, now)).toBe("scheduled");
    expect(giftState({ active: true, validFrom: null, validUntil: null, slotsLeft: 3 }, now)).toBe("active");
  });

  it("paid rate is null until someone unlocked", () => {
    expect(paidRate({ unlocked: 0, paidAfter: 0 })).toBeNull();
    expect(paidRate({ unlocked: 3, paidAfter: 1 })).toBe(33);
  });

  it("builds the share link for posts", () => {
    expect(giftLink("https://steelreed.com", "THREADS20", "vi")).toBe("https://steelreed.com/me/pro/?gift=THREADS20");
    expect(giftLink("https://steelreed.com", "THREADS20", "en")).toBe("https://steelreed.com/en/me/pro/?gift=THREADS20");
  });
});
