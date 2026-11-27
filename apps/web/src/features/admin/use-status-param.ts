"use client";

import { readEnum, useUrlParams } from "@/lib/url-state";

// Bộ lọc trạng thái của một danh sách quản trị nằm trong URL (?status=, mặc định không ghi), để Tổng quan mở sẵn
// đúng bộ lọc và Back quay lại bộ lọc trước (polish-checklist mục 2). Giá trị lạ trong link thì về mặc định.
export function useStatusParam<T extends string>(allowed: readonly T[], fallback: T, key = "status") {
  const [params, setParams] = useUrlParams();
  const value = readEnum(params, key, allowed, fallback);
  const setValue = (next: T) => setParams({ [key]: next }, "push", { [key]: fallback });
  return [value, setValue] as const;
}
