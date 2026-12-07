// Phần thuần của bảng quản trị (data-table.tsx): cỡ trang và trang trong URL (?size=&page=), dãy số trang có "…".
import { readPage } from "@/lib/url-state";

export const PAGE_SIZES = [25, 50, 100, 200] as const;
export const ALL_ROWS = "all";
export type PageSize = number | typeof ALL_ROWS;
// "Tất cả" xin từng lô cỡ này (trần của API quản trị), lô sau đi tiếp tới khi đủ.
export const FETCH_ALL_SIZE = 1000;
// Bảng lớn hơn một lô: mặc định 200 dòng một trang, ô Số dòng vẫn chọn được "Tất cả".
export const LARGE_TABLE_SIZE = 200;

// Mở bảng là thấy hết (05/12/2026, chủ dự án): không có ?size= thì "Tất cả" khi tổng ≤ FETCH_ALL_SIZE (hoặc chưa biết tổng),
// nhiều hơn thì LARGE_TABLE_SIZE.
export function defaultPageSize(total?: number): PageSize {
  return total !== undefined && total > FETCH_ALL_SIZE ? LARGE_TABLE_SIZE : ALL_ROWS;
}

type Batch<T> = { items: T[]; next?: string | null; total: number };

// "Tất cả": lô đầu FETCH_ALL_SIZE, còn `next` thì đi tiếp tới hết. `isAuto` (người xem chưa chọn cỡ): tổng vượt một lô thì
// dừng ngay, trả LARGE_TABLE_SIZE dòng đầu và `capped` để bảng chuyển sang trang 200 dòng thay vì tải cả nghìn dòng.
export async function fetchAllRows<T>(load: (cursor: string | null) => Promise<Batch<T>>, isAuto = false) {
  let batch = await load(null);
  if (isAuto && batch.total > FETCH_ALL_SIZE) return { items: batch.items.slice(0, LARGE_TABLE_SIZE), total: batch.total, next: null, capped: true };
  const items = [...batch.items];
  while (batch.next && batch.items.length) {
    batch = await load(batch.next);
    items.push(...batch.items);
  }
  return { items, total: batch.total, next: null, capped: false };
}

type Params = { get(name: string): string | null };

// ?size= là một cỡ trong PAGE_SIZES hoặc "all"; không có hoặc lạ (gõ tay, link cũ) thì về mặc định (defaultPageSize).
export function readPageSize(params: Params, fallback: PageSize = ALL_ROWS, key = "size"): PageSize {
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

// --- Bảng phân trang ở server (07/12/2026, chủ dự án: "mọi bảng quản trị có thể dài ra phân trang y như Người dùng"):
// ?page= (1-based) và ?size= trong URL, mặc định 50 dòng; API nhận page 0-based + size, trả {items, total, page, size}.

export const DEFAULT_PAGE_SIZE = 50;
// Bỏ ?page=1 khỏi URL cho gọn (như PEOPLE_DEFAULTS).
export const PAGE_DEFAULTS = { page: "1" };

export type Paging = { size: PageSize; page: number };

export function readPaging(params: Params, fallback: PageSize = DEFAULT_PAGE_SIZE): Paging {
  const size = readPageSize(params, fallback);
  return { size, page: readTablePage(params, size) };
}

// Tham số page/size cho API: page 0-based; "Tất cả" = một trang FETCH_ALL_SIZE dòng (trần của API).
export function pagingQuery({ size, page }: Paging): { page: string; size: string } {
  return size === ALL_ROWS ? { page: "0", size: String(FETCH_ALL_SIZE) } : { page: String(page - 1), size: String(size) };
}

// Trang trong URL vượt số trang (lọc hẹp lại, xoá dòng): trả trang cuối còn dòng; null = trang đang đúng.
export function clampedPage({ size, page }: Paging, total: number): number | null {
  if (size === ALL_ROWS || total === 0) return null;
  const last = pageCount(total, size);
  return page > last ? last : null;
}
