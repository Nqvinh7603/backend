"use client";

import { api } from "@/features/api/client";

// API của "Chạy từng dòng" (Spring Boot /api/trace): xếp hàng một lần chạy, hỏi kết quả, đọc số lượt hôm nay.
// limit 0 = không có giới hạn theo ngày (Pro).
export type TraceQuota = { limit: number; used: number; remaining: number };
export type TraceRun = { id: string; status: "QUEUED" | "RUNNING" | "DONE" | "FAILED"; queuePosition: number; error?: string; trace?: unknown; quota: TraceQuota };

export const fetchQuota = () => api<TraceQuota>("/trace/quota");
export const startTrace = (source: string, stdin: string) => api<TraceRun>("/trace/runs", { method: "POST", body: { source, stdin } });
export const fetchTrace = (id: string) => api<TraceRun>(`/trace/runs/${encodeURIComponent(id)}`);
export const isSettled = (run: TraceRun) => run.status === "DONE" || run.status === "FAILED";

// Chuyển code từ trang khác sang (bài tập đang làm, khối code của bài học): ghi vào sessionStorage rồi mở /practice/trace/.
const HANDOFF = "sr-trace-handoff";
export const DRAFT = "sr-trace-draft";
export type Handoff = { code: string; stdin: string };

export function handOff(code: string, stdin = "") {
  try {
    window.sessionStorage.setItem(HANDOFF, JSON.stringify({ code, stdin }));
  } catch {
    // Trình duyệt chặn sessionStorage: trang kia mở với ví dụ mặc định.
  }
}

export function takeHandoff(): Handoff | null {
  try {
    const raw = window.sessionStorage.getItem(HANDOFF);
    if (!raw) return null;
    window.sessionStorage.removeItem(HANDOFF);
    const value = JSON.parse(raw) as Partial<Handoff>;
    return typeof value.code === "string" ? { code: value.code, stdin: typeof value.stdin === "string" ? value.stdin : "" } : null;
  } catch {
    return null;
  }
}
