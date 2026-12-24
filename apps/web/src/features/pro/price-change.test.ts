import { describe, expect, it } from "vitest";
import { planChangeLine, priceChange } from "./price-change";
import type { ProPlan } from "./types";

const FROM = "2026-12-31T17:00:00Z";
const plan = (code: string, priceVnd: number, more: Partial<ProPlan> = {}): ProPlan => ({ code, name: code, priceVnd, months: 3, tier: code.startsWith("MAX") ? "MAX" : "PRO", ...more });

describe("Announced price changes", () => {
  it("given a scheduled price, then the line has the Vietnamese day and the new price", () => {
    expect(planChangeLine(plan("PRO_3M", 109_000, { nextPriceVnd: 149_000, nextPriceFrom: FROM }), "vi")).toBe("Từ 01/01/2027: 149.000đ");
    expect(planChangeLine(plan("PRO_3M", 109_000, { nextPriceVnd: 149_000, nextPriceFrom: FROM }), "en")).toBe("From Jan 1, 2027: 149.000đ");
  });

  it("given an end of sale, then the line says so, whatever price is scheduled", () => {
    const life = plan("PRO_LIFE", 299_000, { availableUntil: FROM, nextPriceVnd: 399_000, nextPriceFrom: FROM });
    expect(planChangeLine(life, "vi")).toBe("Ngừng bán từ 01/01/2027");
    expect(planChangeLine(life, "en")).toBe("No longer sold from Jan 1, 2027");
  });

  it("given nothing scheduled, or an API that does not send the fields yet, then there is no line and no table", () => {
    const plans = [plan("PRO_7D", 19_000, { nextPriceVnd: null, nextPriceFrom: null, availableUntil: null }), plan("PRO_3M", 149_000)];
    for (const one of plans) expect(planChangeLine(one, "vi")).toBeNull();
    expect(priceChange(plans, "vi")).toBeNull();
    expect(priceChange(null, "vi")).toBeNull();
  });

  it("given several changes, then the table lists only the plans that change, Pro before Max, lifetime with no new price", () => {
    const change = priceChange(
      [
        plan("MAX_1M", 99_000, { months: 1, nextPriceVnd: 149_000, nextPriceFrom: FROM }),
        plan("PRO_LIFE", 299_000, { lifetime: true, months: 36, availableUntil: FROM }),
        plan("PRO_7D", 19_000, { months: 0, days: 7 }),
        plan("PRO_3M", 109_000, { nextPriceVnd: 149_000, nextPriceFrom: FROM }),
      ],
      "vi",
    );
    expect(change?.day).toBe("01/01/2027");
    expect(change?.rows).toEqual([
      { code: "PRO_3M", name: "PRO_3M", now: "109.000đ", next: "149.000đ" },
      { code: "PRO_LIFE", name: "PRO_LIFE", now: "299.000đ", next: null },
      { code: "MAX_1M", name: "MAX_1M", now: "99.000đ", next: "149.000đ" },
    ]);
  });

  it("given two dates, then the table is about the nearest one", () => {
    const change = priceChange([plan("PRO_3M", 109_000, { nextPriceVnd: 149_000, nextPriceFrom: FROM }), plan("MAX_3M", 249_000, { nextPriceVnd: 349_000, nextPriceFrom: "2027-02-01T00:00:00+07:00" })], "vi");
    expect(change).toEqual({ day: "01/01/2027", rows: [{ code: "PRO_3M", name: "PRO_3M", now: "109.000đ", next: "149.000đ" }] });
  });
});
