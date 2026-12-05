import type { SimProgress } from "@/features/progress/schema";

// Trạng thái của một luồng theo kho tiến độ (features/progress, đồng bộ theo tài khoản): xem tới bước cuối là xong,
// đã bấm Tiếp ít nhất một lần là đang chạy dở. Hàm thuần, không đọc dữ liệu luồng (trang danh sách chỉ có id và số bước).
export type FlowStatus = "done" | "doing" | "todo";
export type FlowRef = { id: string; total: number };

export function flowStatus(progress: SimProgress | undefined, total: number): FlowStatus {
  if (!progress || progress.step < 2) return "todo";
  return progress.step >= total ? "done" : "doing";
}

// Luồng chạy dở gần nhất (để "Tiếp tục"), hoặc null khi không có.
export function lastUnfinished(flows: FlowRef[], sims: Record<string, SimProgress> | undefined): { id: string; step: number } | null {
  let best: { id: string; step: number; at: number } | null = null;
  for (const flow of flows) {
    const progress = sims?.[flow.id];
    if (flowStatus(progress, flow.total) !== "doing" || !progress) continue;
    if (!best || progress.at > best.at) best = { id: flow.id, step: progress.step, at: progress.at };
  }
  return best && { id: best.id, step: best.step };
}

export function doneCount(flows: FlowRef[], sims: Record<string, SimProgress> | undefined) {
  return flows.filter((flow) => flowStatus(sims?.[flow.id], flow.total) === "done").length;
}
