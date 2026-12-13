import type { AwsRun } from "./types";

// Máy trạng thái của một lượt chạy AWS lab (thuần, test được): bấm Chạy → gửi → chờ máy (vị trí, ước lượng) → chạy (khởi
// động AWS giả lập, chạy script) → chấm xong (từng check ✓/✗) hoặc lỗi. Giờ (now) luôn truyền vào từ effect, không đọc
// Date.now() khi render.
export type RunError = { kind: "rate"; seconds: number } | { kind: "offline" } | { kind: "pro" } | { kind: "run"; detail?: string | null } | { kind: "error"; detail?: string | null };

export type RunState =
  | { status: "idle" }
  | { status: "starting" }
  | { status: "queued"; run: AwsRun }
  | { status: "running"; run: AwsRun; startedAt: number }
  | { status: "done"; run: AwsRun }
  | { status: "failed"; error: RunError };

export type RunEvent = { type: "start" } | { type: "received"; run: AwsRun; now: number } | { type: "error"; error: RunError } | { type: "reset" };

export const IDLE: RunState = { status: "idle" };

export function reduceRun(state: RunState, event: RunEvent): RunState {
  switch (event.type) {
    case "start":
      return { status: "starting" };
    case "reset":
      return IDLE;
    case "error":
      return { status: "failed", error: event.error };
    case "received": {
      const run = event.run;
      if (run.phase === "QUEUED") return { status: "queued", run };
      if (run.phase === "RUNNING") return { status: "running", run, startedAt: state.status === "running" ? state.startedAt : event.now };
      if (run.phase === "DONE" && run.result) return { status: "done", run };
      return { status: "failed", error: { kind: "run", detail: run.error } };
    }
  }
}

// Một lượt đang bay: nút Chạy bị khoá, trang hỏi tiếp.
export function isBusy(state: RunState) {
  return state.status === "starting" || state.status === "queued" || state.status === "running";
}

// Khởi động emulator trong sandbox mất ~1–3 giây (đo ở spike): qua mốc này thì coi như đang chạy script.
export const BOOT_MS = 3000;

export type StepKey = "boot" | "run" | "grade";
export type StepStatus = "pending" | "active" | "done" | "failed";
export type Step = { key: StepKey; status: StepStatus };

export function runSteps(state: RunState, now: number): Step[] {
  const steps = (boot: StepStatus, run: StepStatus, grade: StepStatus): Step[] => [
    { key: "boot", status: boot },
    { key: "run", status: run },
    { key: "grade", status: grade },
  ];
  switch (state.status) {
    case "idle":
    case "starting":
    case "queued":
      return steps("pending", "pending", "pending");
    case "running":
      return now - state.startedAt < BOOT_MS ? steps("active", "pending", "pending") : steps("done", "active", "pending");
    case "done":
      return steps("done", "done", "done");
    case "failed":
      return state.error.kind === "run" ? steps("done", "failed", "pending") : steps("pending", "pending", "pending");
  }
}

// Câu tiến độ hiện dưới nút Chạy: chờ máy / khởi động / chạy.
export type Progress = { kind: "sending" } | { kind: "queued"; position: number; etaSeconds: number } | { kind: "boot" } | { kind: "running" } | null;

export function runProgress(state: RunState, now: number): Progress {
  if (state.status === "starting") return { kind: "sending" };
  if (state.status === "queued") return { kind: "queued", position: state.run.position, etaSeconds: state.run.etaSeconds };
  if (state.status === "running") return now - state.startedAt < BOOT_MS ? { kind: "boot" } : { kind: "running" };
  return null;
}

// Lỗi khi gửi / hỏi: 429 → chờ (Retry-After), 503 → máy chấm AWS chưa chạy, 403 pro_required → cần Pro.
export function errorFrom(status: number, code: string | undefined, retryAfter: number | undefined, detail?: string): RunError {
  if (status === 429) return { kind: "rate", seconds: retryAfter ?? 10 };
  if (status === 503) return { kind: "offline" };
  if (status === 403 && code === "pro_required") return { kind: "pro" };
  return { kind: "error", detail };
}

// Hỏi dày lúc đầu, thưa dần: AWS lab chạy 5–60 giây, không cần hỏi nhanh như bài Java.
export function awsPollDelay(attempt: number) {
  return Math.min(700 + attempt * 200, 2500);
}
