import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { localePath } from "@/lib/i18n";
import { AI_ANSWERS_PER_DAY } from "@/features/pro/limits";
import { HERO_SCENES, tryGradingHref } from "./hero";
import { todayStrings } from "./strings";

describe("home hero", () => {
  it("given a member, when building the try-grading link, then it opens the AI interview directly", () => {
    expect(tryGradingHref("vi", true)).toBe(localePath("vi", "/interview/ai/"));
    expect(tryGradingHref("en", true)).toBe(localePath("en", "/interview/ai/"));
  });

  it("given a guest, when building the try-grading link, then it goes to sign-in and back to the AI interview", () => {
    for (const locale of ["vi", "en"] as const) {
      expect(tryGradingHref(locale, false)).toBe(`${localePath(locale, "/login/")}?next=${encodeURIComponent(localePath(locale, "/interview/ai/"))}`);
    }
  });

  it("given the notebook price is known or not, when rendering the strip, then the price shows or a neutral phrase replaces it", () => {
    expect(todayStrings("vi").strip.notebook("19.000đ")).toEqual(["Sổ tay", "từ 19.000đ"]);
    expect(todayStrings("vi").strip.notebook(null)).toEqual(["Sổ tay", "theo chủ đề"]);
    expect(todayStrings("en").strip.notebook(null)[1]).not.toMatch(/\d/);
  });

  it("given the free daily quota, when rendering the sample grading, then it shows that quota and not the Max one", () => {
    expect(todayStrings("vi").sheet.quota(AI_ANSWERS_PER_DAY.free)).toBe("còn 1/2 lượt hôm nay");
    expect(todayStrings("en").sheet.quota(AI_ANSWERS_PER_DAY.free)).toBe("1 of 2 left today");
  });

  it("given both locales, when reading the sample grading, then it has covered and missing lines and a follow-up question", () => {
    for (const locale of ["vi", "en"] as const) {
      const sheet = todayStrings(locale).sheet;
      expect(sheet.covered.length).toBeGreaterThan(0);
      expect(sheet.missing.length).toBeGreaterThan(0);
      expect(sheet.follow).toMatch(/\?$/);
    }
  });

  it("given the four failures in the hero, when a guest picks one, then its question exists in both languages and is free to read", () => {
    const content = path.join(__dirname, "../../../../../src/content/interview");
    for (const { topic, slug } of HERO_SCENES) {
      for (const locale of ["vi", "en"]) {
        expect(fs.readFileSync(path.join(content, locale, topic, `${slug}.md`), "utf8"), `${locale}/${topic}/${slug}`).toMatch(/^access: free$/m);
      }
    }
  });
});
