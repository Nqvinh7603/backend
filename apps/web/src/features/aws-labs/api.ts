"use client";

import { api } from "@/features/api/client";
import type { AwsLabDetail, AwsLabListItem, AwsRun } from "./types";

// /api/aws-labs (Spring Boot, phiên cookie). Lệnh ghi đi qua api() nên có CSRF token.
const id = (value: string) => encodeURIComponent(value);

export const fetchAwsLabs = () => api<{ items: AwsLabListItem[] }>("/aws-labs");
export const fetchAwsLab = (slug: string) => api<AwsLabDetail>(`/aws-labs/${id(slug)}`);
// 403 pro_required (bài Pro), 429 (đang có lượt chạy / quá giới hạn / hàng đợi đầy, Retry-After), 503 (máy chấm AWS tắt).
export const startAwsRun = (slug: string, script: string) => api<AwsRun>(`/aws-labs/${id(slug)}/runs`, { method: "POST", body: { script } });
export const fetchAwsRun = (run: string) => api<AwsRun>(`/aws-labs/runs/${id(run)}`);
// 403 solution_locked khi chưa qua bài.
export const fetchAwsSolution = (slug: string) => api<{ solution: string }>(`/aws-labs/${id(slug)}/solution`);
