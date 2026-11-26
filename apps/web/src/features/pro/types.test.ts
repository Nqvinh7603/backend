import { describe, expect, it } from "vitest";
import { cheapestPlan, effectivePrice, formatVnd, validateRequest, type ProPlan } from "./types";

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
  it("accepts an empty form and LinkedIn / GitHub links", () => {
    expect(validateRequest("", "")).toBeNull();
    expect(validateRequest("Phỏng vấn senior", "https://www.linkedin.com/in/someone")).toBeNull();
    expect(validateRequest("", "https://github.com/someone")).toBeNull();
  });

  it("rejects other links and more than 500 characters in all", () => {
    expect(validateRequest("", "https://evil.example/x")).toBe("bad_url");
    expect(validateRequest("x".repeat(480), "https://github.com/abcdefghijklmnopqrstuvwxyz")).toBe("too_long");
  });
});
