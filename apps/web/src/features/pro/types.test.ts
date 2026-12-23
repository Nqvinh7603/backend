import { describe, expect, it } from "vitest";
import { proStrings } from "./strings";
import { trustStrings } from "./trust";
import { cheapestPlan, comboAsPlan, effectivePrice, formatThousands, formatVnd, profileLink, validateRequest, type ProPlan } from "./types";

const plan3: ProPlan = { code: "PRO_3M", name: "3 tháng", priceVnd: 79000, months: 3, promo: { priceVnd: 49000, remaining: 12 } };
const plan12: ProPlan = { code: "PRO_12M", name: "12 tháng", priceVnd: 199000, months: 12 };

describe("pro pricing", () => {
  it("formats VND the Vietnamese way", () => {
    expect(formatVnd(79000)).toBe("79.000đ");
    expect(formatVnd(199000)).toBe("199.000đ");
  });

  it("given a promo with seats left, then the promo price with the regular one to strike through", () => {
    expect(effectivePrice(plan3)).toEqual({ price: 49000, regular: 79000, isPromo: true, remaining: 12 });
  });

  it("given the promo cap is reached or the end date passed, then the regular price", () => {
    expect(effectivePrice({ ...plan3, promo: { priceVnd: 49000, remaining: 0 } }).price).toBe(79000);
    expect(effectivePrice({ ...plan3, promo: { priceVnd: 49000, remaining: 5, endsAt: "2026-01-01T00:00:00Z" } }, Date.parse("2026-02-01")).isPromo).toBe(false);
  });

  it("picks the cheapest plan for the CTA", () => {
    expect(cheapestPlan([plan12, plan3]).code).toBe("PRO_3M");
  });
});

describe("pro request form", () => {
  it("needs a LinkedIn or GitHub link; the goal is optional", () => {
    expect(validateRequest("Phỏng vấn senior", " ")).toBe("no_url");
    expect(validateRequest("Phỏng vấn senior", "https://www.linkedin.com/in/someone")).toBeNull();
    expect(validateRequest("", "https://github.com/someone")).toBeNull();
  });

  it("takes links pasted without https:// and country hosts of LinkedIn", () => {
    expect(profileLink(" linkedin.com/in/someone ")).toBe("https://linkedin.com/in/someone");
    expect(validateRequest("", "github.com/someone")).toBeNull();
    expect(validateRequest("", "https://vn.linkedin.com/in/someone")).toBeNull();
    expect(validateRequest("", "https://github.com.evil.example/someone")).toBe("bad_url");
    expect(validateRequest("", "https://github.com")).toBe("bad_url");
  });

  it("rejects other links and more than 500 characters in all", () => {
    expect(validateRequest("", "https://evil.example/x")).toBe("bad_url");
    expect(validateRequest("x".repeat(480), "https://github.com/abcdefghijklmnopqrstuvwxyz")).toBe("too_long");
  });
});

describe("pricing from 13/12/2026 (copy)", () => {
  it("Given the 1-month plan, Then English says 1 month, not 1 months", () => {
    expect(proStrings("en").perMonths(1)).toBe("1 month");
    expect(proStrings("en").perMonths(3)).toBe("3 months");
    expect(proStrings("vi").perMonths(1)).toBe("1 tháng");
  });

  it("Given the launch-week bonus, Then the line is the owner's copy; no refund guarantee anywhere in the Pro copy", () => {
    expect(proStrings("vi").bonus(1)).toBe("Mua gói 3 tháng trước 12/12: tặng thêm 1 tháng");
    expect(proStrings("vi").noRenewal).toBe("Không tự gia hạn, không trừ tiền định kỳ.");
    for (const locale of ["vi", "en"] as const) {
      const text = proStrings(locale);
      expect(text.noRenewal).toMatch(/renewal|gia hạn/);
      const trust = trustStrings(locale);
      // Không hứa hoàn tiền vô điều kiện, không hứa thời gian trả lời (chủ dự án).
      expect(JSON.stringify({ facts: trust.facts, faq: trust.faq("a@b.c") })).not.toMatch(/không cần lý do|no questions asked|Hoàn tiền trong 7|Full refund|trong ngày|same day|trong 24|within 24/);
    }
  });
});

describe("combo Pro + notebooks", () => {
  it("writes the saving in thousands, rounded down", () => {
    expect(formatThousands(29_000)).toBe("29k");
    expect(formatThousands(29_500)).toBe("29k");
  });

  it("is picked like a 3-month Pro plan, with no promo", () => {
    expect(comboAsPlan({ code: "COMBO_3M_NB_ALL", name: "Combo", priceVnd: 179_000, months: 3, separateVnd: 208_000, savingVnd: 29_000 })).toEqual({ code: "COMBO_3M_NB_ALL", name: "Combo", priceVnd: 179_000, months: 3, tier: "PRO" });
  });
});
