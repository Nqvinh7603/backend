"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type CursorPage } from "@/features/api/client";
import { errorMessage } from "./use-resource";

// Danh sách phân trang con trỏ của API ({items, nextCursor}): trang đầu tải khi `first` đổi (setState chỉ trong callback
// của promise), "Tải thêm" nối tiếp, reload() tải lại từ đầu sau một thao tác. `path(cursor)` dựng URL cho từng trang.
export function useCursorList<T>(path: (cursor: string | null) => string | null) {
  const first = path(null);
  const [version, setVersion] = useState(0);
  const [items, setItems] = useState<T[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setLoading] = useState(false);

  useEffect(() => {
    if (!first) return;
    let isCancelled = false;
    api<CursorPage<T>>(first).then(
      (page) => {
        if (isCancelled) return;
        setItems(page.items);
        setCursor(page.nextCursor ?? null);
        setError(null);
      },
      (cause: unknown) => !isCancelled && setError(errorMessage(cause)),
    );
    return () => {
      isCancelled = true;
    };
  }, [first, version]);

  async function more() {
    const url = cursor ? path(cursor) : null;
    if (!url) return;
    setLoading(true);
    try {
      const page = await api<CursorPage<T>>(url);
      setItems((previous) => [...(previous ?? []), ...page.items]);
      setCursor(page.nextCursor ?? null);
      setError(null);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  const reload = useCallback(() => {
    setError(null);
    setVersion((value) => value + 1);
  }, []);
  return { items, cursor, error, setError, isLoading, more, setItems, reload };
}
