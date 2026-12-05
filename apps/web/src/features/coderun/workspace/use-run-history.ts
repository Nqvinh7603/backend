"use client";

import { useCallback, useSyncExternalStore } from "react";
import { pushRun, readRuns, type RunRecord } from "./workspace-state";

function session(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

// Bộ nhớ đệm theo bài: useSyncExternalStore cần cùng một mảng giữa hai lần đọc khi không có gì đổi.
const cache = new Map<string, RunRecord[]>();
const listeners = new Set<() => void>();
const EMPTY: RunRecord[] = [];

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot(scope: string) {
  if (!cache.has(scope)) cache.set(scope, readRuns(session(), scope));
  return cache.get(scope)!;
}

// Các lần chạy / nộp của một bài trong phiên này (tab "Bài nộp"), sống qua lần chuyển bài trước / sau và tải lại trang.
// HTML dựng sẵn coi như chưa có lần nào; trình duyệt đọc sessionStorage khi gắn.
export function useRunHistory(scope: string) {
  const runs = useSyncExternalStore(
    subscribe,
    () => snapshot(scope),
    () => EMPTY,
  );
  const add = useCallback(
    (record: Omit<RunRecord, "at">) => {
      cache.set(scope, pushRun(session(), scope, { ...record, at: Date.now() }));
      listeners.forEach((listener) => listener());
    },
    [scope],
  );
  return { runs, add };
}
