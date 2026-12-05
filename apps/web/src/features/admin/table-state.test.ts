import { describe, expect, it } from "vitest";
import { pageCount, pageRange, readPageSize, readTablePage, visibleRange } from "./table-state";

const params = (query: string) => new URLSearchParams(query);

describe("pageRange", () => {
  it("lists every page when they fit in the slots", () => {
    expect(pageRange(1, 1)).toEqual([1]);
    expect(pageRange(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("puts a gap only on the far side near the start", () => {
    expect(pageRange(1, 14)).toEqual([1, 2, 3, 4, 5, "gap", 14]);
    expect(pageRange(4, 14)).toEqual([1, 2, 3, 4, 5, "gap", 14]);
  });

  it("puts gaps on both sides in the middle", () => {
    expect(pageRange(7, 14)).toEqual([1, "gap", 6, 7, 8, "gap", 14]);
  });

  it("puts a gap only on the near side at the end", () => {
    expect(pageRange(14, 14)).toEqual([1, "gap", 10, 11, 12, 13, 14]);
    expect(pageRange(11, 14)).toEqual([1, "gap", 10, 11, 12, 13, 14]);
  });

  it("keeps a constant length and clamps out-of-range pages", () => {
    for (let page = 1; page <= 30; page++) expect(pageRange(page, 30)).toHaveLength(7);
    expect(pageRange(99, 30)).toEqual(pageRange(30, 30));
    expect(pageRange(2, 30, 2)).toHaveLength(9);
  });
});

describe("readPageSize", () => {
  it("accepts the offered sizes and all", () => {
    expect(readPageSize(params("size=100"))).toBe(100);
    expect(readPageSize(params("size=all"))).toBe("all");
  });

  it("falls back on a missing or unknown size", () => {
    expect(readPageSize(params(""))).toBe(50);
    expect(readPageSize(params("size=37"))).toBe(50);
    expect(readPageSize(params("size=abc"), 25)).toBe(25);
  });
});

describe("readTablePage", () => {
  it("reads the page and clamps it to the last page", () => {
    expect(readTablePage(params("page=3"), 50)).toBe(3);
    expect(readTablePage(params("page=30"), 50, 685)).toBe(14);
    expect(readTablePage(params("page=-2"), 50, 685)).toBe(1);
  });

  it("is always page 1 when showing all rows", () => {
    expect(readTablePage(params("page=4"), "all", 685)).toBe(1);
  });
});

describe("pageCount and visibleRange", () => {
  it("counts pages and the shown range", () => {
    expect(pageCount(685, 50)).toBe(14);
    expect(pageCount(0, 50)).toBe(1);
    expect(pageCount(685, "all")).toBe(1);
    expect(visibleRange(1, 50, 50, 685)).toEqual({ from: 1, to: 50, total: 685 });
    expect(visibleRange(14, 50, 35, 685)).toEqual({ from: 651, to: 685, total: 685 });
    expect(visibleRange(1, "all", 685, 685)).toEqual({ from: 1, to: 685, total: 685 });
    expect(visibleRange(1, 50, 0, 0)).toEqual({ from: 0, to: 0, total: 0 });
  });
});
