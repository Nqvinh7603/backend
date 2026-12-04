// Phần thuần của bảng quản trị (data-table.tsx): cỡ trang và trang trong URL (?size=&page=), dãy số trang có "…".
import { readPage } from "@/lib/url-state";

export const PAGE_SIZES = [25, 50, 100, 200] as const;
export const ALL_ROWS = "all";
export type PageSize = number | typeof ALL_ROWS;
export const DEFAULT_PAGE_SIZE = 50;
// "Tất cả" xin từng lô cỡ này (trần của API quản trị), lô sau đi tiếp tới khi đủ.
export const FETCH_ALL_SIZE = 1000;

type Params = { get(name: string): string | null };

// ?size= là một cỡ trong PAGE_SIZES hoặc "all"; lạ (gõ tay, link cũ) thì về mặc định.
export function readPageSize(params: Params, fallback: PageSize = DEFAULT_PAGE_SIZE, key = "size"): PageSize {
  const value = params.get(key);
  if (value === ALL_ROWS) return ALL_ROWS;
  const size = Number(value);
  return (PAGE_SIZES as readonly number[]).includes(size) ? size : fallback;
}

// Trang hiện tại kẹp trong [1, số trang] (lọc hẹp lại thì trang 9 cũ không còn); "Tất cả" luôn là trang 1.
export function readTablePage(params: Params, size: PageSize, total?: number) {
  if (size === ALL_ROWS) return 1;
  const page = readPage(params);
  return total === undefined ? page : Math.min(page, pageCount(total, size));
}

export function pageCount(total: number, size: PageSize) {
  return size === ALL_ROWS ? 1 : Math.max(1, Math.ceil(total / size));
}

// Thứ tự dòng đầu / cuối đang hiện (1-based) cho "Hiển thị 1–50 / 685"; không có dòng nào thì 0–0.
export function visibleRange(page: number, size: PageSize, shown: number, total: number) {
  if (!shown) return { from: 0, to: 0, total };
  const from = size === ALL_ROWS ? 1 : (page - 1) * size + 1;
  return { from, to: from + shown - 1, total };
}

export type PageItem = number | "gap";

// Dãy nút số trang, dài cố định (2·siblings + 5) để thanh không nhảy khi bấm: luôn có trang đầu, trang cuối,
// các trang quanh trang hiện tại, và "gap" (…) ở chỗ bị lược.
export function pageRange(current: number, count: number, siblings = 1): PageItem[] {
  const slots = 2 * siblings + 5;
  const range = (start: number, end: number) => Array.from({ length: end - start + 1 }, (_, index) => start + index);
  if (count <= slots) return range(1, count);
  const page = Math.min(Math.max(current, 1), count);
  const left = Math.max(page - siblings, 1);
  const right = Math.min(page + siblings, count);
  const hasLeftGap = left > 3;
  const hasRightGap = right < count - 2;
  const edge = 3 + 2 * siblings;
  if (!hasLeftGap) return [...range(1, edge), "gap", count];
  if (!hasRightGap) return [1, "gap", ...range(count - edge + 1, count)];
  return [1, "gap", ...range(left, right), "gap", count];
}
