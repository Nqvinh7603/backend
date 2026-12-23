import { describe, expect, it } from "vitest";
import { applyFilters, emptyFilters, gridPosts, libraryResults, pageWindow, paginate, readFilters, stageCounts, writeFilters, type LibraryPost } from "./filters";

describe("stage chips", () => {
  const post = (slug: string, stage?: string): LibraryPost => ({ slug, title: slug, description: "", tags: [], minutes: 1, date: "2026-01-01", look: { cover: "all", art: "post" }, stage: stage ? { id: stage, label: stage.toUpperCase(), color: "#000" } : undefined });
  const posts = [post("a", "dsa"), post("b", "java-basics"), post("c", "dsa"), post("d")];

  it("given ?stage=, when read and written, then it round-trips next to the other filters", () => {
    expect(readFilters(new URLSearchParams("stage=dsa")).stage).toBe("dsa");
    expect(writeFilters({ ...emptyFilters, stage: "dsa", page: 2 })).toBe("?stage=dsa&page=2");
  });

  it("given a stage filter, when applied, then only posts of that stage remain (posts without a stage drop out)", () => {
    expect(applyFilters(posts, { ...emptyFilters, stage: "dsa" }).map((item) => item.slug).sort()).toEqual(["a", "c"]);
  });

  it("counts posts per stage in roadmap order and skips stages with no post", () => {
    expect(stageCounts(posts, ["java-basics", "dsa", "spring"]).map((item) => [item.value, item.count])).toEqual([["java-basics", 1], ["dsa", 2]]);
  });
});

describe("gridPosts", () => {
  const items = [{ slug: "lead" }, { slug: "a" }, { slug: "b" }];

  it("given page 1 without filters, then the lead post is not repeated in the grid", () => {
    expect(gridPosts(items, emptyFilters, "lead").map((item) => item.slug)).toEqual(["a", "b"]);
  });

  it("given a filter, a text search or a later page, then the grid is exactly the results", () => {
    for (const change of [{ stage: "dsa" }, { q: "kafka" }, { page: 2 }]) expect(gridPosts(items, { ...emptyFilters, ...change }, "lead")).toEqual(items);
  });
});

const params = (query: string) => new URLSearchParams(query);

describe("library pagination", () => {
  it("reads ?page= and falls back to 1 for missing, zero, negative or non-integer values", () => {
    expect(readFilters(params("page=3")).page).toBe(3);
    for (const bad of ["", "page=0", "page=-2", "page=1.5", "page=abc"]) expect(readFilters(params(bad)).page).toBe(1);
  });

  it("writes page only when it is past the first page, next to the other filters", () => {
    expect(writeFilters({ ...emptyFilters, page: 1 })).toBe("");
    expect(writeFilters({ ...emptyFilters, area: "database", page: 2 })).toBe("?area=database&page=2");
  });

  it("slices 24 posts per page and reports the visible range", () => {
    const items = Array.from({ length: 168 }, (_, index) => index + 1);
    const second = paginate(items, 2);
    expect(second.items).toHaveLength(24);
    expect([second.from, second.to, second.pageCount]).toEqual([25, 48, 7]);
    const last = paginate(items, 7);
    expect([last.from, last.to, last.items.length]).toEqual([145, 168, 24]);
  });

  it("clamps a page past the end to the last page and handles an empty list", () => {
    expect(paginate([1, 2, 3], 9).page).toBe(1);
    expect(paginate(Array.from({ length: 30 }, (_, index) => index), 5).page).toBe(2);
    expect(paginate([], 1)).toMatchObject({ items: [], page: 1, pageCount: 1, from: 0, to: 0 });
  });

  it("keeps the page window at seven slots once there are more than seven pages", () => {
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(1, 12)).toEqual([1, 2, 3, 4, 5, "gap", 12]);
    expect(pageWindow(6, 12)).toEqual([1, "gap", 5, 6, 7, "gap", 12]);
    expect(pageWindow(12, 12)).toEqual([1, "gap", 8, 9, 10, 11, 12]);
    for (let page = 1; page <= 12; page++) expect(pageWindow(page, 12)).toHaveLength(7);
  });
});

describe("libraryResults (page ships only the first 24 posts)", () => {
  const post = (index: number): LibraryPost => ({ slug: `p${index}`, title: `Post ${index}`, description: "", tags: index % 2 ? ["java"] : ["sql"], minutes: index, date: `2026-01-${String(100 - index).padStart(3, "0")}`, look: { cover: "all", art: "post" } });
  const all = Array.from({ length: 60 }, (_, index) => post(index));
  const first = applyFilters(all, emptyFilters).slice(0, 24);

  it("given only the first page and no filters, when rendered, then it shows that page with the real total and page count", () => {
    const result = libraryResults(first, 60, emptyFilters);
    expect(result.items.map((item) => item.slug)).toEqual(first.map((item) => item.slug));
    expect(result).toMatchObject({ page: 1, pageCount: 3, from: 1, to: 24, shownCount: 60, isPending: false });
  });

  it("given only the first page and a filter, a sort or another page, then it waits for the full list", () => {
    expect(libraryResults(first, 60, { ...emptyFilters, tag: "java" }).isPending).toBe(true);
    expect(libraryResults(first, 60, { ...emptyFilters, page: 2 }).isPending).toBe(true);
    expect(libraryResults(first, 60, { ...emptyFilters, sort: "shortest" }).isPending).toBe(true);
  });

  it("given the full list, then it filters and paginates like before, and the default page matches the shipped one", () => {
    expect(libraryResults(all, 60, { ...emptyFilters, tag: "java" })).toMatchObject({ shownCount: 30, pageCount: 2, isPending: false });
    expect(libraryResults(all, 60, emptyFilters).items).toEqual(libraryResults(first, 60, emptyFilters).items);
  });
});
