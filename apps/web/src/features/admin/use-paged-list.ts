"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/features/api/client";
import type { HistoryMode, ParamPatch } from "@/lib/url-state";
import { clampedPage, type Paging } from "./table-state";
import { errorMessage } from "./use-resource";

type SetParams = (patch: ParamPatch, mode?: HistoryMode, defaults?: Record<string, string>) => void;

// Một trang của bảng quản trị phân trang ở server (khuôn của bảng Người dùng): tải `path` mỗi khi nó đổi; câu trả lời về
// trễ của bộ lọc / trang cũ không đè trang mới (số thứ tự lần tải). Giữ trang cũ, mờ đi, trong lúc tải trang mới. Trang
// trong URL vượt số trang thì thay bằng trang cuối. reload() tải lại sau một thao tác. `path` null = không tải.
// `load` (hàm cấp module) thay GET của API, vd. route web thêm chữ từ nội dung (tab Đề thi).
export function usePagedList<R extends { items: unknown[]; total: number }>(path: string | null, paging: Paging, setParams: SetParams, defaults: Record<string, string>, load: (path: string) => Promise<R> = api<R>) {
  const [data, setData] = useState<R | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const latest = useRef(0);
  const { size, page } = paging;

  useEffect(() => {
    if (!path) return;
    const id = ++latest.current;
    const key = `${path}#${version}`;
    load(path).then(
      (result) => {
        if (id !== latest.current) return;
        setData(result);
        setError(null);
        setLoadedKey(key);
        const last = clampedPage({ size, page }, result.total);
        if (last !== null) setParams({ page: last }, "replace", defaults);
      },
      (cause: unknown) => {
        if (id !== latest.current) return;
        setError(errorMessage(cause));
        setLoadedKey(key);
      },
    );
  }, [path, version, size, page, setParams, defaults, load]);

  return { data, error, isLoading: loadedKey !== `${path}#${version}`, reload: () => setVersion((value) => value + 1), setData };
}
