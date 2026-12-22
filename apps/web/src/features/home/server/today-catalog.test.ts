import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), cacheLife: () => undefined, cacheTag: () => undefined }));

import type { QuestionCard } from "@/features/interview/deck";
import { getTodayCatalog, levelQuestions } from "./today-catalog";

const card = (id: string, more: Partial<QuestionCard> = {}): QuestionCard => ({ id, title: id, level: "mid", access: "free", topic: id, href: `/${id}/`, ...more });

describe("catalog for today's card", () => {
  it("Given free, Pro and Max questions, Then free ones come first and Max ones are left out", () => {
    const cards = levelQuestions([card("p", { access: "pro" }), card("x", { access: "pro", max: true }), card("f"), card("s", { access: "pro", level: "senior" })], "mid");
    expect(cards.map((item) => item.id)).toEqual(["f", "p"]);
  });

  it("Given no free Senior question, Then a Senior falls back to free Middle questions before Junior ones", () => {
    const cards = levelQuestions([card("j", { level: "junior" }), card("m"), card("s", { access: "pro", level: "senior" })], "senior");
    expect(cards.map((item) => item.id)).toEqual(["s", "m", "j"]);
  });

  it.each(["vi", "en"] as const)("Given the real content in %s, Then every level has a free question, a free starter exercise and a starter simulation", async (locale) => {
    const catalog = await getTodayCatalog(locale);
    for (const level of ["junior", "mid", "senior"] as const) {
      expect(catalog.questions[level].some((item) => item.access === "free")).toBe(true);
      expect(catalog.exercises.find((item) => item.id === catalog.starters[level].exercise)?.access).toBe("free");
      expect(catalog.simulations.some((item) => item.id === catalog.starters[level].simulation)).toBe(true);
    }
    expect(catalog.posts.some((post) => post.access === "free")).toBe(true);
  });
});
