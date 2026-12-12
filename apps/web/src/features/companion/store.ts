"use client";

import { useSyncExternalStore } from "react";
import { readHidden, writeHidden } from "./companion";
import type { FeedbackKind } from "./feedback";

// Trạng thái chung của Reed và hộp góp ý, để chân trang (link "Góp ý & báo lỗi", "Hiện Reed") và bảng của Reed cùng điều
// khiển: hộp đang mở với tab nào, Reed có đang bị ẩn bởi người xem không (localStorage, đọc sau khi hydrate).
// ready: lựa chọn của trình duyệt đã đọc xong (máy chủ và lần vẽ hydrate: false).
type State = { dialog: FeedbackKind | null; hidden: boolean; ready: boolean };

let state: State = { dialog: null, hidden: false, ready: false };
let isLoaded = false;
const listeners = new Set<() => void>();

function emit(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function storage() {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function subscribe(listener: () => void) {
  if (!isLoaded) {
    isLoaded = true;
    state = { ...state, hidden: readHidden(storage()), ready: true };
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const SERVER_STATE: State = { dialog: null, hidden: true, ready: false };

// Máy chủ: coi như ẩn (không vẽ nút nổi vào HTML tĩnh); trình duyệt đọc lựa chọn thật rồi mới hiện.
export function useCompanionState(): State {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
}

export function openFeedback(kind: FeedbackKind = "BUG") {
  emit({ dialog: kind });
}

export function closeFeedback() {
  emit({ dialog: null });
}

export function setCompanionHidden(hidden: boolean) {
  writeHidden(storage(), hidden);
  emit({ hidden });
}
