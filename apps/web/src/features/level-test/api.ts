"use client";

import { api } from "@/features/api/client";
import { localePath, type Locale } from "@/lib/i18n";
import type { Attempt, Board, Eligibility, Review, ShownQuestion } from "./scoring";

// Gọi API Kiểm tra trình độ từ trình duyệt (cùng origin, cookie phiên). Chữ câu hỏi và báo cáo đi qua route của web
// (/level-test/q|review/<id>/), route đó hỏi lại API bằng chính phiên này.
export const fetchEligibility = () => api<Eligibility>("/level-test/me");
// Công khai, cache 1 phút: maxLaunched cho khách biết Pro Max đã ra mắt (thẻ thứ ba ở "Theo gói của bạn").
export const fetchLaunch = () => api<{ enabled: boolean; maxLaunched?: boolean }>("/level-test/enabled");
export const startAttempt = (lang: Locale) => api<Attempt>("/level-test/attempts", { method: "POST", body: { lang } });
export const answerQuestion = (id: string, position: number, option: number | null) => api<Attempt>(`/level-test/attempts/${id}/answer`, { method: "POST", body: { position, option } });
export const sendSignals = (id: string, signals: { focusLosses: number; fullscreenExits: number; pasteAttempts: number; maxInsert: number }) =>
  api<void>(`/level-test/attempts/${id}/signals`, { method: "POST", body: signals, keepalive: true });
export const runCode = (id: string, mode: "RUN" | "SUBMIT", source: string) => api<{ id: string; status: string }>(`/level-test/attempts/${id}/code/runs`, { method: "POST", body: { mode, source } });
export const finishCode = (id: string, source: string) => api<Attempt>(`/level-test/attempts/${id}/code/finish`, { method: "POST", body: { source } });
export const shareAttempt = (id: string) => api<{ id: string }>(`/level-test/attempts/${id}/share`, { method: "POST" });
export const fetchBoard = (week: "current" | "previous") => api<Board>(`/level-test/leaderboard?week=${week}`);

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { headers: { Accept: "application/json" }, cache: "no-store" });
  if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
  return (await response.json()) as T;
}

export const fetchQuestion = (locale: Locale, id: string) => getJson<{ attempt: Attempt; question: ShownQuestion | null }>(localePath(locale, `/level-test/q/${id}/`));
export const fetchReview = (locale: Locale, id: string) => getJson<Review>(localePath(locale, `/level-test/review/${id}/`));
