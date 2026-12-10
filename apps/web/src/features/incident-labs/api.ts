"use client";

import { api } from "@/features/api/client";
import type { Attempt, LabDetail, LabListItem, LabResult, Telemetry, Verification } from "./types";

// /api/incident-labs (Spring Boot, phiên cookie). Mọi lệnh ghi đi qua api() nên có CSRF token.
const id = (value: string) => encodeURIComponent(value);

export const fetchLabs = () => api<{ items: LabListItem[] }>("/incident-labs");
export const fetchLab = (slug: string) => api<LabDetail>(`/incident-labs/${id(slug)}`);
export const fetchTelemetry = (slug: string) => api<Telemetry>(`/incident-labs/${id(slug)}/telemetry`);
export const startAttempt = (slug: string) => api<Attempt>(`/incident-labs/${id(slug)}/attempts`, { method: "POST" });
// 409 khi đã mở hết gợi ý hoặc lượt đã xong.
export const revealHint = (attempt: string) => api<Attempt>(`/incident-labs/attempts/${id(attempt)}/hints`, { method: "POST" });
// 409 khi lượt này đã trả lời.
export const answerRootCause = (attempt: string, option: string) => api<Attempt>(`/incident-labs/attempts/${id(attempt)}/root-cause`, { method: "POST", body: { option } });
// 429 rate_limited (Retry-After) và 503 runner_unavailable đến từ máy chạy code chung, như bài tập.
export const startVerification = (attempt: string, files: { path: string; content: string }[]) => api<Verification>(`/incident-labs/attempts/${id(attempt)}/verifications`, { method: "POST", body: { files } });
export const fetchVerification = (attempt: string, run: string) => api<Verification>(`/incident-labs/attempts/${id(attempt)}/verifications/${id(run)}`);
// 409 nếu chưa sửa xong hoặc chưa trả lời nguyên nhân gốc.
export const resolveAttempt = (attempt: string) => api<LabResult>(`/incident-labs/attempts/${id(attempt)}/resolve`, { method: "POST" });
export const abandonAttempt = (attempt: string) => api<LabResult>(`/incident-labs/attempts/${id(attempt)}/abandon`, { method: "POST" });
export const fetchResult = (attempt: string) => api<LabResult>(`/incident-labs/attempts/${id(attempt)}/result`);

export const isVerificationDone = (run: Verification) => run.status === "DONE" || run.status === "FAILED";
