"use client";

import { useEffect } from "react";
import { ApiError, api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { HEARTBEAT_MS } from "./presence-format";

// Nhịp "đang online" (08/12/2026), gắn một lần trong khung app: chỉ khi đã đăng nhập và tab đang hiện; gửi ngay khi tab hiện
// lại, dừng khi ẩn. Không WebSocket. API ghi tối đa một lần mỗi nhịp và bỏ qua khi chủ site đăng nhập hộ (ở đây cũng không gửi).
// Phiên hết hạn (401) thì dừng tới lần tải trang sau.
export function PresenceHeartbeat() {
  const { realUser } = useCurrentUser();
  const isActive = Boolean(realUser && !realUser.impersonation);

  useEffect(() => {
    if (!isActive) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    let isStopped = false;
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = undefined;
    };
    const beat = () =>
      api("/me/presence", { method: "POST" }).catch((cause: unknown) => {
        if (cause instanceof ApiError && cause.status === 401) {
          isStopped = true;
          stop();
        }
      });
    const sync = () => {
      stop();
      if (isStopped || document.visibilityState !== "visible") return;
      void beat();
      timer = setInterval(beat, HEARTBEAT_MS);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [isActive]);

  return null;
}
