import { describe, expect, it } from "vitest";
import { applyFilters, readFilters } from "./filters";
import type { PracticeSummary } from "./types";

const item = (slug: string, patch: Partial<PracticeSummary>): PracticeSummary => ({ slug, title: slug, kind: "fix-ai", difficulty: "easy", minutes: 10, topic: "java-core", access: "free", lab: null, order: 1, ...patch });
const items = [item("a", {}), item("b", { kind: "write", difficulty: "hard", topic: "concurrency" }), item("c", { difficulty: "medium" })];

describe("bộ lọc Luyện code", () => {
  it("Given query string có giá trị lạ, When đọc, Then giá trị lạ về Tất cả", () => {
    expect(readFilters(new URLSearchParams("topic=kafka&difficulty=senior&kind=fix-ai&status=done"), ["java-core"])).toEqual({ q: "", topic: "", difficulty: "", kind: "fix-ai", status: "done" });
  });

  it("Given chủ đề, độ khó, loại bài, When lọc, Then chỉ còn bài khớp mọi điều kiện", () => {
    expect(applyFilters(items, { topic: "java-core", difficulty: "", kind: "fix-ai", status: "" }, () => undefined).map((x) => x.slug)).toEqual(["a", "c"]);
    expect(applyFilters(items, { topic: "", difficulty: "hard", kind: "", status: "" }, () => undefined).map((x) => x.slug)).toEqual(["b"]);
  });

  it("Given lọc theo trạng thái, When tiến độ đã tải / chưa tải, Then lọc theo trạng thái / chưa lọc", () => {
    const status = { a: "done", b: "attempted", c: "todo" } as const;
    expect(applyFilters(items, { topic: "", difficulty: "", kind: "", status: "done" }, (slug) => status[slug as keyof typeof status]).map((x) => x.slug)).toEqual(["a"]);
    expect(applyFilters(items, { topic: "", difficulty: "", kind: "", status: "done" }, () => undefined)).toHaveLength(3);
  });

  it("Given a search query, When filtering, Then only titles that match (accent-insensitive) stay", () => {
    const named = [item("x", { title: "Đối soát hoá đơn" }), item("y", { title: "Deadlock" })];
    expect(applyFilters(named, { q: "doi soat", topic: "", difficulty: "", kind: "", status: "" }, () => undefined).map((x) => x.slug)).toEqual(["x"]);
    expect(readFilters(new URLSearchParams("q=lru"), []).q).toBe("lru");
  });
});
