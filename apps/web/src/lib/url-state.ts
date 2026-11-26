// Trạng thái lọc / tìm / sắp xếp / trang nằm trong query string: chia sẻ link được, Back / Forward về đúng chỗ.
// Phần thuần (patchSearch, readEnum, readPage) chạy cả trên server; useUrlParams chỉ chạy trên trình duyệt.
// Ghi bằng window.history: Next 16 đồng bộ useSearchParams mà không tải lại trang tĩnh (docs: "Using the native History API").
"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

export type ParamPatch = Record<string, string | number | null | undefined>;
// push: một bước Back được (đổi bộ lọc, sang trang). replace: thay tại chỗ (các lần gõ tiếp theo trong cùng một lượt tìm).
export type HistoryMode = "push" | "replace";

// Áp `patch` lên query string hiện tại. Giá trị rỗng, null, undefined, hoặc bằng `defaults[key]` thì xoá khỏi URL cho gọn.
// Giữ nguyên thứ tự và các tham số không liên quan (utm_…). Trả "?a=b" hoặc "".
export function patchSearch(search: string, patch: ParamPatch, defaults: Record<string, string> = {}): string {
  const params = new URLSearchParams(search);
  for (const [key, raw] of Object.entries(patch)) {
    const value = raw === null || raw === undefined ? "" : String(raw);
    if (!value.trim() || value === defaults[key]) params.delete(key);
    else params.set(key, value);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

type Params = { get(name: string): string | null };

// Đọc một giá trị thuộc danh sách cho phép; lạ (link cũ, gõ tay) thì về mặc định.
export function readEnum<T extends string>(params: Params, key: string, allowed: readonly T[], fallback: T): T {
  const value = params.get(key);
  return (allowed as readonly string[]).includes(value ?? "") ? (value as T) : fallback;
}

// Trang ≥ 1, số nguyên; còn lại là 1.
export function readPage(params: Params, key = "page") {
  const page = Number(params.get(key));
  return Number.isInteger(page) && page > 1 ? page : 1;
}

export function useUrlParams() {
  const params = useSearchParams();
  const setParams = useCallback((patch: ParamPatch, mode: HistoryMode = "push", defaults?: Record<string, string>) => {
    const next = patchSearch(window.location.search, patch, defaults);
    if (next === window.location.search) return;
    // Bỏ #neo khi đổi bộ lọc: neo cũ (chữ cái, mục) có thể không còn trong kết quả mới.
    window.history[mode === "push" ? "pushState" : "replaceState"](null, "", `${window.location.pathname}${next}`);
  }, []);
  return [params, setParams] as const;
}
