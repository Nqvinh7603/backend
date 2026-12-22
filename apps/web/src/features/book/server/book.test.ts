import { describe, expect, it, vi } from "vitest";
import { getBookChapters, getChapterSheets } from "./book";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/features/interview/server/catalog", () => ({ getPostInterviewLinks: async () => ({ questions: [] }) }));
vi.mock("@/features/posts/server/markdown", () => ({ renderMarkdown: async (markdown: string) => ({ html: markdown }) }));
vi.mock("@shared/data/roadmap", () => ({
  coreSlugs: new Set<string>(),
  isCoreNode: () => false,
  stages: [{ id: "java", title: { vi: "1. Java" }, goal: { vi: "" }, level: "junior", nodes: [{ id: "n", title: { vi: "N" }, posts: ["open", "locked"] }] }],
}));
vi.mock("@/features/content/server/visibility", () => ({
  visibilitySets: async () => ({ hidden: new Set(), members: new Set(), featured: new Set(), pro: new Set(["locked"]), proOnly: new Set() }),
}));
const POST = `---
title: Bài
date: 2026-12-01
---

Mở bài.

## 1. Phần đầu

Ý đầu tiên.

<!-- paywall -->

## 2. Phần sau

Ý ở phần sau.
`;
vi.mock("node:fs/promises", () => ({ default: { readdir: async () => ["open.md", "locked.md"], readFile: async () => POST } }));

describe("getChapterSheets", () => {
  it("bài miễn phí in cả bài, bài Pro chỉ in phần xem trước", async () => {
    expect((await getBookChapters("vi"))[0].postCount).toBe(2);
    const sheets = await getChapterSheets("vi", "java");
    expect(sheets.open.sections.map((section) => section.title)).toEqual(["Phần đầu", "Phần sau"]);
    expect(sheets.locked.sections.map((section) => section.title)).toEqual(["Phần đầu"]);
  });
});
