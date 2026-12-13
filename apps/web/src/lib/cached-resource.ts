"use client";

import { useCallback, useEffect, useState } from "react";

// Dữ liệu danh sách giữ lại giữa các lần mở tab (13/12/2026, lỗi chủ dự án báo: đổi tab Viết code ↔ Review PR lần nào
// cũng hiện khung chờ rồi mới có dữ liệu). Kiểu stale-while-revalidate tối giản: lần đầu tải thì "loading"; từ lần sau
// trả ngay bản đã có rồi lặng lẽ tải lại ở nền (không khung chờ), có bản mới thì thay. Lỗi khi đã có bản cũ: giữ bản cũ.
// Request đang bay cho cùng một khoá được gộp làm một. Bộ nhớ sống trong tab trình duyệt (module), tải lại trang là mất.
export type Resource<T> = { status: "loading" } | { status: "error" } | { status: "ready"; data: T };

const cache = new Map<string, unknown>();
const inflight = new Map<string, Promise<unknown>>();

export function loadShared<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;
  const request = fetcher()
    .then((data) => {
      cache.set(key, data);
      return data;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, request);
  return request;
}

export function readCached<T>(key: string): T | undefined {
  return cache.get(key) as T | undefined;
}

// Chỉ cho test.
export function clearResourceCache() {
  cache.clear();
  inflight.clear();
}

const initial = <T,>(key: string): Resource<T> => (cache.has(key) ? { status: "ready", data: cache.get(key) as T } : { status: "loading" });

export function useCachedResource<T>(key: string, fetcher: () => Promise<T>): { resource: Resource<T>; retry: () => void } {
  const [resource, setResource] = useState<Resource<T>>(() => initial<T>(key));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let isCurrent = true;
    loadShared(key, fetcher)
      .then((data) => isCurrent && setResource({ status: "ready", data }))
      .catch(() => isCurrent && setResource((current) => (current.status === "ready" ? current : { status: "error" })));
    return () => {
      isCurrent = false;
    };
    // fetcher là hàm module cố định cho mỗi khoá; đổi khoá hay bấm Thử lại mới tải lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);
  const retry = useCallback(() => {
    setResource({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);
  return { resource, retry };
}
