import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { notebookPrices, policyPath, policyStrings, priceRows, showAiInterview } from "./policy";
import type { ProPlan } from "./types";
import { DAILY_LIMITS } from "./plans-compare";

describe("Plan policy page (/pro/chinh-sach/, /en/pro/policy/)", () => {
  it("given each language, then the page has its own slug", () => {
    expect(policyPath("vi")).toBe("/pro/chinh-sach/");
    expect(policyPath("en")).toBe("/en/pro/policy/");
  });

  it("given the AI interview flag is not launched (or unknown), then its quota section stays hidden", () => {
    expect(showAiInterview(null)).toBe(false);
    expect(showAiInterview({ everyone: ["notebook"], members: ["notebook", "reviewPr"] })).toBe(false);
  });

  it("given the AI interview flag is launched for members or everyone, then the quota section shows", () => {
    expect(showAiInterview({ everyone: [], members: ["aiInterview"] })).toBe(true);
    expect(showAiInterview({ everyone: ["aiInterview"], members: [] })).toBe(true);
  });

  it("given live prices, then Pro comes before Max, Max shows its launch price and notebooks show a range", () => {
    const plans: ProPlan[] = [
      { code: "MAX_3M", name: "Max 3 tháng", priceVnd: 249000, months: 3, tier: "MAX", maxDiscount: { kind: "launch", priceVnd: 174000, percentOff: 30, endsAt: "2026-12-18T09:44:49Z" } },
      { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109000, months: 3, tier: "PRO", promo: { priceVnd: 49000, remaining: 10 } },
      { code: "PRO_1M", name: "Pro 1 tháng", priceVnd: 45000, months: 1, tier: "PRO" },
    ];
    const rows = priceRows("vi", plans, { code: "COMBO_3M_NB_ALL", name: "Pro 3 tháng + trọn bộ sổ tay", priceVnd: 179000, months: 3, savingVnd: 29000 }, notebookPrices({ notebooks: [{ priceVnd: 25000 }, { priceVnd: 19000 }, { priceVnd: 29000 }], combo: { priceVnd: 99000 } }));
    expect(rows.map((r) => r.name)).toEqual(["Pro 1 tháng", "Pro 3 tháng", "Max 3 tháng", "Pro 3 tháng + trọn bộ sổ tay", "Sổ tay (mỗi cuốn)", "Trọn bộ 7 sổ tay"]);
    expect(rows[1].note).toBe("Khuyến mãi: 49.000đ khi còn suất");
    expect(rows[2].note).toBe("Ưu đãi ra mắt −30%: 174.000đ đến 18/12/2026");
    expect(rows[4].price).toBe("19.000đ – 29.000đ");
    expect(rows[5].price).toBe("99.000đ");
  });

  it("given the API is down, then there are no price rows (the page points to /pro instead)", () => {
    expect(priceRows("en", null, null, notebookPrices(null))).toEqual([]);
  });

  it("given both languages, then they carry the same sections and worked examples", () => {
    const vi = policyStrings("vi");
    const en = policyStrings("en");
    expect(vi.title).toBe("Chính sách gói & nâng cấp");
    expect(vi.sections("a@b").length).toBe(en.sections("a@b").length);
    expect(vi.examples.length).toBe(en.examples.length);
    expect(vi.examples[0]).toEqual(["Pro 12 tháng vừa mua → Max 1 tháng", "Trả giá Max. Max chạy 1 tháng, rồi đủ 12 tháng Pro chạy tiếp"]);
    expect(en.sections("a@b").find((s) => s.id === "refunds")?.items.join(" ")).toContain("does not promise refunds");
  });

  it("given the pause rule and early buyers, then both languages state them with the date and promise no Pro money off Max", () => {
    const vi = JSON.stringify(policyStrings("vi").sections("a@b"));
    const en = JSON.stringify(policyStrings("en").sections("a@b"));
    for (const text of ["tạm dừng khi Max chạy", "Tiền Pro không trừ vào giá Max", "trước 00:00 ngày 22/12/2026", "không cam kết hoàn tiền"]) expect(vi).toContain(text);
    for (const text of ["pauses while Max runs", "No Pro value is taken off the Max price", "before 00:00 on 22 December 2026"]) expect(en).toContain(text);
  });

  it("given the daily limits in the copy, then they are the API's defaults", () => {
    const config = readFileSync(join(process.cwd(), "../api/src/main/resources/application.yml"), "utf8");
    expect(config).toContain(`\${PRO_DAILY_LIMIT:${DAILY_LIMITS.proAnswers}}`);
    expect(config).toMatch(new RegExp(`per-day: [^\n]*${DAILY_LIMITS.codeRuns}`));
    for (const locale of ["vi", "en"] as const) {
      const text = JSON.stringify(policyStrings(locale).sections("a@b"));
      expect(text).toContain(String(DAILY_LIMITS.proAnswers));
      expect(text).toContain(String(DAILY_LIMITS.codeRuns));
    }
  });
});
