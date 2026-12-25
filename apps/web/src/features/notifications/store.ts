"use client";

import { useSyncExternalStore } from "react";
import { api } from "@/features/api/client";
import type { NotificationPage } from "./types";

// Số chưa đọc dùng chung cho chuông và trang Thông báo. version tăng mỗi khi danh sách đổi, để chỗ đang mở đọc lại từ API.
type State = { unread: number; version: number };
const EMPTY: State = { unread: 0, version: 0 };
let state = EMPTY;
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useNotificationState = () => useSyncExternalStore(subscribe, () => state, () => EMPTY);

export const resetNotifications = () => set(EMPTY);

/** Đọc lại số chưa đọc; khác số đang có thì danh sách đang mở cũng đọc lại. Lỗi thì giữ số cũ. */
export async function refreshUnread() {
  try {
    const { unread } = await api<{ unread: number }>("/me/notifications/unread");
    if (unread !== state.unread) set({ unread, version: state.version + 1 });
  } catch {
    // lần tới hỏi lại
  }
}

export async function loadPage(options: { before?: number; unread?: boolean } = {}) {
  const query = new URLSearchParams();
  if (options.before) query.set("before", String(options.before));
  if (options.unread) query.set("unread", "true");
  const page = await api<NotificationPage>(`/me/notifications${query.size ? `?${query}` : ""}`);
  if (page.unread !== state.unread) set({ unread: page.unread });
  return page;
}

/** keepalive: bấm vào thông báo là rời trang ngay. */
export async function markRead(id: number) {
  set({ unread: Math.max(0, state.unread - 1) });
  await api(`/me/notifications/${id}/read`, { method: "POST", keepalive: true }).catch(() => refreshUnread());
}

export async function markAllRead(upTo: number) {
  await api(`/me/notifications/read?upTo=${upTo}`, { method: "POST" });
  set({ version: state.version + 1 });
  await refreshUnread();
}

export async function remove(id: number) {
  await api(`/me/notifications/${id}`, { method: "DELETE" });
  await refreshUnread();
}
