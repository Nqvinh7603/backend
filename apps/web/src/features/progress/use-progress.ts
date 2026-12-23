"use client";

import { useEffect, useSyncExternalStore } from "react";
import { api, ApiError } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { isEmptyStore, type Store } from "./schema";
import { getProgress, getServerProgress, onLocalWrite, replaceProgress, subscribeProgress } from "./store";
import { createSyncEngine, type Remote, type SyncStatus } from "./sync-engine";

// Một bộ đồng bộ cho cả trang, nối vào /api/progress (Spring Boot) và kho localStorage.
let engine: ReturnType<typeof createSyncEngine> | null = null;

function syncEngine() {
  if (engine) return engine;
  const created = createSyncEngine({
    fetchRemote: () => api<Remote>("/progress"),
    putRemote: (body) => api<{ version: number }>("/progress", { method: "PUT", body }),
    getLocal: getProgress,
    replaceLocal: replaceProgress,
    statusOf: (error) => (error instanceof ApiError ? error.status : undefined),
  });
  onLocalWrite(() => created.noteLocalWrite());
  // Rời trang hoặc chuyển tab thì đẩy ngay phần đang chờ.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void created.flush();
  });
  engine = created;
  return created;
}

// Đẩy ngay phần tiến độ đang chờ lên /api/progress (xong buổi học đầu: không đợi hết thời gian gom).
export function flushProgress() {
  return engine ? engine.flush() : Promise.resolve();
}

// Thành viên và số liệu trên máy đã gộp với tài khoản (khách, hay chưa đồng bộ xong: false).
export function hasSyncedProgress() {
  return engine?.hasPulled() ?? false;
}

// Bật đồng bộ theo người đang đăng nhập. Gọi ở mọi màn dùng tiến độ (useProgress đã gọi sẵn); gọi nhiều lần không sao.
export function useProgressSync() {
  const { user, isLoading } = useCurrentUser();
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!isLoading) syncEngine().setUser(userId);
  }, [isLoading, userId]);
}

// Tiến độ hiện tại, tự vẽ lại khi đổi (kể cả từ tab khác hoặc sau khi gộp với server).
// Trên server và lúc hydrate trả bản rỗng, nên phần hiện số liệu nên chịu được lần vẽ đầu rỗng.
export function useProgress(): Store {
  useProgressSync();
  return useSyncExternalStore(subscribeProgress, getProgress, getServerProgress);
}

const noop = () => () => {};

// Trạng thái đồng bộ để hiện một dòng nhỏ ("Đã lưu vào tài khoản"…). "local" = chưa đăng nhập.
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    typeof window === "undefined" ? noop : (listener) => syncEngine().onStatus(listener),
    () => syncEngine().status(),
    () => "local",
  );
}

// Đã biết chắc có tiến độ hay không: khách và máy đã có số liệu thì biết ngay; máy mới của thành viên phải đợi lần đồng bộ đầu.
export function useProgressSettled() {
  const { user, isLoading } = useCurrentUser();
  const status = useSyncStatus();
  const store = useProgress();
  return !isLoading && (!user || !isEmptyStore(store) || status === "synced" || status === "error");
}

// Đã chạy trên trình duyệt chưa (để không hiện số 0 nhấp nháy trước khi đọc localStorage).
export function useHydrated() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

// Đồng hồ dùng chung để tính thẻ đến hạn: đọc lúc vào trang và khi gọi refreshNow() (bắt đầu/kết thúc lượt ôn).
// Không gọi Date.now() lúc render để trang dựng sẵn (prerender) được; trên server là 0.
const clock = { now: 0, listeners: new Set<() => void>() };

export function refreshNow() {
  clock.now = Date.now();
  for (const listener of clock.listeners) listener();
  return clock.now;
}

export function useNow() {
  return useSyncExternalStore(
    (listener) => {
      clock.listeners.add(listener);
      return () => {
        clock.listeners.delete(listener);
      };
    },
    () => clock.now || (clock.now = Date.now()),
    () => 0,
  );
}
