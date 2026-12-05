"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/features/api/client";

type Result<T> = { path: string; version: number; data?: T; error?: string };

export function errorMessage(cause: unknown) {
  return cause instanceof ApiError || cause instanceof Error ? cause.message : String(cause);
}

// Tải một GET của API cho một màn quản trị. setState chỉ chạy trong callback của promise (react-hooks/set-state-in-effect),
// đổi path hay gọi reload() là tải lại; trong lúc tải lại vẫn giữ dữ liệu cũ để bảng không nháy rỗng.
// `load` (hàm cấp module, không tạo mới mỗi lần render) thay một GET bằng nhiều trang gộp lại.
export function useResource<T>(path: string | null, load: (path: string) => Promise<T> = api<T>) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);

  useEffect(() => {
    if (!path) return;
    let isCancelled = false;
    load(path).then(
      (data) => !isCancelled && setResult({ path, version, data }),
      (cause: unknown) => !isCancelled && setResult((previous) => ({ path, version, data: previous?.path === path ? previous.data : undefined, error: errorMessage(cause) })),
    );
    return () => {
      isCancelled = true;
    };
  }, [path, version, load]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const isCurrent = result?.path === path;
  return {
    data: isCurrent ? result?.data : undefined,
    error: isCurrent ? result?.error : undefined,
    isLoading: Boolean(path) && (!isCurrent || result?.version !== version),
    reload,
  };
}
