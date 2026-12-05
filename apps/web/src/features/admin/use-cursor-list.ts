"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type CursorPage } from "@/features/api/client";
import { FETCH_ALL_SIZE } from "./table-state";
import { errorMessage } from "./use-resource";

// Danh sách phân trang con trỏ của API ({items, nextCursor}). Mở là thấy hết (05/12/2026): khi `first` đổi thì tải trang đầu
// rồi đi tiếp các trang sau tới hết hoặc tới FETCH_ALL_SIZE dòng; còn nữa thì "Tải thêm" nối tiếp. setState chỉ trong callback
// của promise; reload() tải lại từ đầu sau một thao tác. `path(cursor)` dựng URL cho từng trang.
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
    // `path` đổi theo mỗi lần render; URL các trang sau dựng từ `first` cùng tham số cursor.
    const next = (after: string) => `${first}${first.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(after)}`;
    (async () => {
      let page = await api<CursorPage<T>>(first);
      const rows = [...page.items];
      while (page.nextCursor && page.items.length && rows.length < FETCH_ALL_SIZE && !isCancelled) {
        page = await api<CursorPage<T>>(next(page.nextCursor));
        rows.push(...page.items);
      }
      return { rows, cursor: page.nextCursor ?? null };
    })().then(
      (result) => {
        if (isCancelled) return;
        setItems(result.rows);
        setCursor(result.cursor);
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
