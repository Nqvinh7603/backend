import { describe, expect, it } from "vitest";
import { clampedPage, defaultPageSize, fetchAllRows, pageCount, pageRange, pagingQuery, readPageSize, readPaging, readTablePage, visibleRange } from "./table-state";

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

  it("falls back on a missing or unknown size: all rows by default", () => {
    expect(readPageSize(params(""))).toBe("all");
    expect(readPageSize(params("size=37"))).toBe("all");
    expect(readPageSize(params("size=abc"), 200)).toBe(200);
  });
});

describe("defaultPageSize", () => {
  it("Given an unknown total or one batch at most, Then all rows", () => {
    expect(defaultPageSize()).toBe("all");
    expect(defaultPageSize(685)).toBe("all");
    expect(defaultPageSize(1000)).toBe("all");
  });
  it("Given more than one batch, Then 200 per page", () => {
    expect(defaultPageSize(1001)).toBe(200);
  });
});

describe("fetchAllRows", () => {
  const rows = (from: number, count: number) => Array.from({ length: count }, (_, index) => from + index);
  // Lô giả: 1000 dòng một lô, `next` là chỉ số dòng kế tiếp.
  const source = (total: number) => {
    const calls: (string | null)[] = [];
    const load = async (cursor: string | null) => {
      calls.push(cursor);
      const start = Number(cursor ?? 0);
      const count = Math.min(1000, total - start);
      return { items: rows(start, count), total, next: start + count < total ? String(start + count) : null };
    };
    return { calls, load };
  };

  it("Given 685 rows, Then one request and every row", async () => {
    const { calls, load } = source(685);
    const result = await fetchAllRows(load, true);
    expect(result.items).toHaveLength(685);
    expect(result.capped).toBe(false);
    expect(calls).toEqual([null]);
  });

  it("Given 2500 rows chosen as All, Then follows next to the end", async () => {
    const { calls, load } = source(2500);
    const result = await fetchAllRows(load);
    expect(result.items).toEqual(rows(0, 2500));
    expect(calls).toEqual([null, "1000", "2000"]);
  });

  it("Given 2500 rows and no size chosen, Then stops after one batch with the first 200 rows", async () => {
    const { calls, load } = source(2500);
    const result = await fetchAllRows(load, true);
    expect(result).toMatchObject({ total: 2500, capped: true });
    expect(result.items).toEqual(rows(0, 200));
    expect(calls).toEqual([null]);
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

describe("server-paged tables (page/size in the URL, 0-based page at the API)", () => {
  it("Given no params, Then 50 rows on page 1, asked as page 0", () => {
    const paging = readPaging(params(""));
    expect(paging).toEqual({ size: 50, page: 1 });
    expect(pagingQuery(paging)).toEqual({ page: "0", size: "50" });
  });

  it("Given page 3 of 25, Then API page 2; Given All, Then one 1000-row page", () => {
    expect(pagingQuery(readPaging(params("page=3&size=25")))).toEqual({ page: "2", size: "25" });
    expect(pagingQuery(readPaging(params("page=4&size=all")))).toEqual({ page: "0", size: "1000" });
  });

  it("Given a page past the end, Then the last page; inside, empty or All, Then no change", () => {
    expect(clampedPage({ size: 50, page: 9 }, 120)).toBe(3);
    expect(clampedPage({ size: 50, page: 3 }, 120)).toBeNull();
    expect(clampedPage({ size: 50, page: 9 }, 0)).toBeNull();
    expect(clampedPage({ size: "all", page: 1 }, 5000)).toBeNull();
  });
});
