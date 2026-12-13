import { describe, expect, it } from "vitest";
import { dealLeft, timedPromoUntil } from "./deal";
import { effectivePrice, type ProPlan } from "./types";

const plan12: ProPlan = {
  code: "PRO_12M",
  name: "Pro 12 tháng",
  priceVnd: 199000,
  months: 12,
  promo: { priceVnd: 149000, remaining: 999_990, endsAt: "2026-12-31", startsOn: "2026-12-28", until: "2026-12-31T17:00:00Z", limited: false },
};

describe("dealLeft", () => {
  it("given more than a day, when formatting, then days and a two-digit clock", () => {
    expect(dealLeft((3 * 86_400 + 4 * 3600 + 12 * 60 + 9) * 1000, "vi")).toBe("3 ngày 04:12:09");
    expect(dealLeft((86_400 + 1) * 1000, "en")).toBe("1d 00:00:01");
  });

  it("given under a day or past the end, when formatting, then only the clock", () => {
    expect(dealLeft(59_000, "vi")).toBe("00:00:59");
    expect(dealLeft(-5_000, "vi")).toBe("00:00:00");
  });
});

describe("timed promo", () => {
  it("given an unlimited promo with an end, then the countdown end; a slot promo or an old API has none", () => {
    expect(timedPromoUntil(plan12)).toBe("2026-12-31T17:00:00Z");
    expect(timedPromoUntil({ promo: { priceVnd: 49000, remaining: 10, limited: true, until: "2026-12-31T17:00:00Z" } })).toBeNull();
    expect(timedPromoUntil({ promo: { priceVnd: 49000, remaining: 10 } })).toBeNull();
  });

  it("given the deal, when pricing with a clock, then it ends at 00:00 Vietnam time after the last day, not at 07:00 on it", () => {
    expect(effectivePrice(plan12, Date.parse("2026-12-31T16:59:59Z")).price).toBe(149000);
    expect(effectivePrice(plan12, Date.parse("2026-12-31T17:00:00Z")).price).toBe(199000);
    // Without a clock (prerender) the API's word counts: it only sends the promo while it applies.
    expect(effectivePrice(plan12).price).toBe(149000);
  });
});
