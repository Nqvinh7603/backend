import { describe, expect, it } from "vitest";
import { countUnlocks, readLocked, rememberLocked, unlockLines, type UnlockCounts } from "./checkout-unlocks";

const NOW = Date.parse("2026-12-27T03:00:00Z");
const counts: UnlockCounts = { pro: 1250, max: 40, exercises: 62, topics: { spring: { title: "Spring Boot", pro: 30, max: 4 }, tiny: { title: "Testing", pro: 1, max: 0 } } };
const texts = (tier: "PRO" | "MAX", locked: Parameters<typeof unlockLines>[3], locale: "vi" | "en" = "vi") => unlockLines(locale, tier, counts, locked).lines.map((line) => line.text);

function fakeStore() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
}

describe("counting what a paid plan opens", () => {
  it("Given free, Pro and Max questions, Then free ones and repeats are left out", () => {
    const deck = [
      { id: "a", topic: "spring", access: "free" },
      { id: "b", topic: "spring", access: "pro" },
      { id: "b", topic: "spring", access: "pro" },
      { id: "c", topic: "spring", access: "pro", max: true as const },
      { id: "d", topic: "jvm", access: "pro" },
    ];
    const result = countUnlocks(deck, [{ id: "spring", title: "Spring Boot" }], [{ access: "free" }, { access: "pro" }, { access: "pro_only" }]);
    expect(result).toEqual({ pro: 2, max: 1, exercises: 2, topics: { spring: { title: "Spring Boot", pro: 1, max: 1 } } });
  });
});

describe("lines above the QR code", () => {
  it("Given a locked Pro question, Then it is named and not counted twice in its topic", () => {
    expect(texts("PRO", { title: "Bean là gì?", topic: "spring" })).toEqual(["Mở ngay “Bean là gì?” bạn vừa xem", "Thêm 29 câu về Spring Boot", "Tổng cộng mở thêm 1.250 câu phỏng vấn và 62 bài tập code, SQL"]);
  });

  it("Given a Max question and a Pro plan, Then it says the plan does not open it", () => {
    const { lines } = unlockLines("vi", "PRO", counts, { title: "Sự cố", topic: "spring", max: true });
    expect(lines[0]).toEqual({ text: "“Sự cố” chỉ có ở Pro Max, gói này chưa mở được", isMissing: true });
    expect(lines[1].text).toBe("Thêm 30 câu về Spring Boot");
  });

  it("Given the same question and a Max plan, Then it opens and Max questions are counted", () => {
    expect(texts("MAX", { title: "Sự cố", topic: "spring", max: true })).toEqual(["Mở ngay “Sự cố” bạn vừa xem", "Thêm 33 câu về Spring Boot", "Tổng cộng mở thêm 1.290 câu phỏng vấn và 62 bài tập code, SQL"]);
  });

  it("Given nothing remembered, a post, or a topic with no other question, Then no empty line", () => {
    expect(texts("PRO", null)).toHaveLength(1);
    expect(texts("PRO", { title: "Bài về index" })).toHaveLength(2);
    expect(texts("PRO", { title: "Mock", topic: "tiny" })).toHaveLength(2);
    expect(texts("PRO", { title: "Mock", topic: "gone" })).toHaveLength(2);
  });

  it("Given English, Then English copy and number format", () => {
    expect(texts("PRO", { title: "What is a bean?", topic: "spring" }, "en")[2]).toContain("1,250 more interview questions");
  });
});

describe("remembering the locked item", () => {
  it("Given it was seen less than a day ago, Then it comes back; after a day it does not", () => {
    const store = fakeStore();
    rememberLocked({ title: "Bean là gì?", topic: "spring" }, NOW, store);
    expect(readLocked(NOW + 3_600_000, store)).toEqual({ title: "Bean là gì?", topic: "spring" });
    expect(readLocked(NOW + 25 * 3_600_000, store)).toBeNull();
  });

  it("Given broken data or a blocked store, Then nothing is shown and nothing throws", () => {
    for (const raw of ["{", "null", "[]", JSON.stringify({ title: 4, at: NOW }), JSON.stringify({ title: "x" })]) expect(readLocked(NOW, { getItem: () => raw })).toBeNull();
    const blocked = { setItem: () => { throw new Error("blocked"); }, getItem: () => { throw new Error("blocked"); } };
    expect(() => rememberLocked({ title: "x" }, NOW, blocked)).not.toThrow();
    expect(readLocked(NOW, blocked)).toBeNull();
  });
});
