import { describe, expect, it, vi } from "vitest";
import { AREAS } from "@shared/lib/taxonomy";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

const { loadPracticeExercisesForTest: load } = await import("./catalog");

describe("danh mục Luyện code", () => {
  it("Given thư mục bài tập của API, When đọc lúc build, Then có đủ bài (kể cả 6 bài sửa code AI), metadata hợp lệ, cả hai ngôn ngữ", async () => {
    const [vi, en] = await Promise.all([load("vi"), load("en")]);
    expect(vi.length).toBeGreaterThanOrEqual(10);
    expect(en.map((item) => item.slug)).toEqual(vi.map((item) => item.slug));
    expect(vi.filter((item) => item.kind === "fix-ai").length).toBeGreaterThanOrEqual(6);
    for (const [index, item] of vi.entries()) {
      expect(AREAS as readonly string[]).toContain(item.topic);
      expect(item.minutes).toBeGreaterThan(0);
      expect(item.title).not.toEqual(en[index].title);
      expect(item.statement.trim()).not.toEqual("");
      expect(Boolean(item.aiClaim)).toBe(item.kind === "fix-ai");
    }
  });

  it("Given bài thuộc lab, When đọc, Then lab là slug bài viết; bài sửa code AI đứng riêng", async () => {
    const all = await load("vi");
    expect(all.find((item) => item.slug === "exception-trong-java")?.lab).toBe("exception-trong-java");
    expect(all.filter((item) => item.kind === "fix-ai").every((item) => item.lab === null)).toBe(true);
  });
});
