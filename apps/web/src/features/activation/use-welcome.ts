"use client";

import { useEffect, useState } from "react";
import { api } from "@/features/api/client";
import { ONBOARDED_COOKIE } from "@/features/auth/post-auth";

// Trạng thái bước làm quen của thành viên (GET /api/welcome): level, mục tiêu, required = tài khoản mới chưa qua bước làm
// quen bắt buộc (09/12/2026). Một lần hỏi mỗi lần tải trang, dùng chung cho OnboardingGate và "Hôm nay của bạn". Đã qua
// (hoặc không bị ép): nhớ ở máy theo tài khoản để các lần tải sau không hỏi API nữa.
export type WelcomeState = { level?: string | null; goal?: string | null; pending?: boolean; required?: boolean };

const DONE_KEY = "sr-onboarded";
let current: { userId: number; promise: Promise<WelcomeState | null> } | null = null;

export function loadWelcome(userId: number): Promise<WelcomeState | null> {
  if (current?.userId === userId) return current.promise;
  const promise = api<WelcomeState>("/welcome")
    .then((state) => {
      if (state && !state.required) rememberOnboarded(userId);
      return state ?? null;
    })
    .catch(() => null);
  current = { userId, promise };
  return promise;
}

export function isRememberedOnboarded(userId: number) {
  try {
    return localStorage.getItem(DONE_KEY) === String(userId);
  } catch {
    return false;
  }
}

// Xong / bỏ qua bước làm quen: nhớ ở máy, và đặt cookie 1 ngày để proxy thôi chuyển hướng ngay (bộ nhớ 5 giây của nó về
// phiên có thể còn nói onboarding=true).
export function rememberOnboarded(userId: number) {
  try {
    localStorage.setItem(DONE_KEY, String(userId));
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ tốn thêm một lần hỏi API mỗi lần tải trang.
  }
  if (current?.userId === userId) current = { userId, promise: current.promise.then((state) => (state ? { ...state, required: false } : state)) };
}

export function setOnboardedCookie() {
  document.cookie = `${ONBOARDED_COOKIE}=1; Path=/; Max-Age=86400; SameSite=Lax`;
}

// Trạng thái cho thành viên đang đăng nhập (undefined = khách / đang hỏi).
export function useWelcomeState(userId: number | undefined) {
  const [state, setState] = useState<{ userId: number; value: WelcomeState | null } | null>(null);
  useEffect(() => {
    if (userId === undefined) return;
    let isCancelled = false;
    void loadWelcome(userId).then((value) => !isCancelled && setState({ userId, value }));
    return () => {
      isCancelled = true;
    };
  }, [userId]);
  return state && state.userId === userId ? state.value : undefined;
}
