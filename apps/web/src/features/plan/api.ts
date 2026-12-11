"use client";

import { api, ApiError } from "@/features/api/client";
import type { PlanRequest, PlanView } from "./plan";

// Lộ trình của chính mình: null khi chưa lập (API trả 404).
export async function fetchPlan(): Promise<PlanView | null> {
  try {
    return await api<PlanView>("/me/plan");
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export const savePlan = (request: PlanRequest) => api<PlanView>("/me/plan", { method: "PUT", body: request });
export const tickItem = (id: number, done: boolean) => api<void>(`/me/plan/items/${id}`, { method: "PUT", body: { done } });
export const deletePlan = () => api<void>("/me/plan", { method: "DELETE" });
