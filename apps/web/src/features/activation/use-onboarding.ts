"use client";

import { useEffect, useSyncExternalStore } from "react";
import { api } from "@/features/api/client";
import type { OnboardingState } from "./onboarding";

// Một bản trạng thái "Bắt đầu" cho cả trang (bảng ở Hôm nay, ô nhỏ ở sidebar, lời mừng): hỏi API một lần mỗi lần tải trang,
// hỏi lại khi quay lại tab và sau những việc có thể vừa xong một bước (chạy code, xem hết mô phỏng).
// Thành viên đã hết 7 ngày hoặc đã ẩn danh sách: nhớ ở máy (localStorage, theo tài khoản) để các lần tải sau không hỏi API nữa.
const HIDDEN_KEY = "onboarding-hidden";

let state: OnboardingState | null = null;
let userId: number | null = null;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: OnboardingState | null) {
  state = next;
  if (next && !next.visible) remember(true);
  listeners.forEach((listener) => listener());
}

function remember(hidden: boolean) {
  try {
    if (userId === null) return;
    if (hidden) localStorage.setItem(HIDDEN_KEY, String(userId));
    else localStorage.removeItem(HIDDEN_KEY);
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ tốn thêm một lần hỏi API mỗi lần tải trang.
  }
}

function isRememberedHidden() {
  try {
    return userId !== null && localStorage.getItem(HIDDEN_KEY) === String(userId);
  } catch {
    return false;
  }
}

export function loadOnboarding(force = false) {
  if (inFlight || (!force && (state || isRememberedHidden()))) return;
  inFlight = api<OnboardingState>("/onboarding")
    .then((next) => set(next ?? null))
    .catch(() => undefined)
    .finally(() => {
      inFlight = null;
    });
}

// Gọi sau một việc có thể vừa hoàn thành một bước (chỉ khi danh sách còn đang hiện).
export function refreshOnboarding() {
  if (state?.visible) loadOnboarding(true);
}

const reportedFlows = new Set<string>();

// Một lần mỗi luồng trong trang; danh sách đã ẩn (hết 7 ngày, đã xong) thì thôi không báo.
export function reportSimulationDone(flow: string) {
  if (reportedFlows.has(flow) || (state && !state.visible) || isRememberedHidden()) return;
  reportedFlows.add(flow);
  api<OnboardingState>("/onboarding/simulation", { method: "POST", body: { flow } })
    .then((next) => next && set(next))
    .catch(() => undefined);
}

export function dismissOnboarding() {
  if (state) set({ ...state, visible: false });
  remember(true);
  api<void>("/onboarding/dismiss", { method: "POST" }).catch(() => undefined);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// userId: thành viên đang đăng nhập (undefined = khách / chưa biết: không hỏi gì).
export function useOnboarding(user: number | undefined) {
  const enabled = user !== undefined;
  useEffect(() => {
    if (user === undefined) return;
    if (userId !== user) {
      userId = user;
      state = null;
    }
    loadOnboarding();
    const onVisible = () => document.visibilityState === "visible" && refreshOnboarding();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [user]);
  const current = useSyncExternalStore(subscribe, () => state, () => null);
  return enabled ? current : null;
}
