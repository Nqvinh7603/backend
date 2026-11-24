import { describe, expect, it } from "vitest";
import { emptyFilters, pageWindow, paginate, readFilters, writeFilters } from "./filters";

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
