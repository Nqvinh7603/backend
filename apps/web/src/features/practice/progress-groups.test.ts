import { describe, expect, it } from "vitest";
import { groupItems, levelProgress, matchesSearch, percent } from "./progress-groups";
import type { Difficulty } from "./types";

type Item = { slug: string; title: string; difficulty: Difficulty; topic: string };
const items: Item[] = [
  { slug: "a", title: "Đối soát hoá đơn", difficulty: "easy", topic: "java-core" },
  { slug: "b", title: "Deadlock chuyển tiền", difficulty: "hard", topic: "concurrency" },
  { slug: "c", title: "Phân trang", difficulty: "easy", topic: "database" },
  { slug: "d", title: "LRU", difficulty: "medium", topic: "java-core" },
];
const done = new Set(["a", "d"]);
const isDone = (item: Item) => done.has(item.slug);

describe("levelProgress", () => {
  it("given items and done marks, then each difficulty gets done/total, including empty levels", () => {
    expect(levelProgress(items, (item) => item.difficulty, isDone)).toEqual({ easy: { done: 1, total: 2 }, medium: { done: 1, total: 1 }, hard: { done: 0, total: 1 } });
    expect(levelProgress([], (item: Item) => item.difficulty, isDone).hard).toEqual({ done: 0, total: 0 });
  });

  it("given status not loaded yet, then nothing counts as done", () => {
    expect(levelProgress(items, (item) => item.difficulty, () => undefined).easy).toEqual({ done: 0, total: 2 });
  });
});

describe("groupItems", () => {
  it("groups by key in the given order, keeps item order, unknown keys last", () => {
    const groups = groupItems(items, (item) => item.topic, isDone, ["database", "java-core"]);
    expect(groups.map((group) => group.key)).toEqual(["database", "java-core", "concurrency"]);
    expect(groups[1]).toMatchObject({ done: 2, total: 2 });
    expect(groups[1].items.map((item) => item.slug)).toEqual(["a", "d"]);
  });

  it("given no items, then there are no groups", () => {
    expect(groupItems([], (item: Item) => item.topic, isDone)).toEqual([]);
  });
});

describe("percent and search", () => {
  it("rounds and survives an empty total", () => {
    expect(percent({ done: 1, total: 3 })).toBe(33);
    expect(percent({ done: 0, total: 0 })).toBe(0);
  });

  it("matches without case or Vietnamese accents", () => {
    expect(matchesSearch("Đối soát hoá đơn", "doi soat")).toBe(true);
    expect(matchesSearch("Đối soát hoá đơn", "HOÁ")).toBe(true);
    expect(matchesSearch("LRU", "  ")).toBe(true);
    expect(matchesSearch("LRU", "cache")).toBe(false);
  });
});
