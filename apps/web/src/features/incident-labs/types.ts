// Kiểu dữ liệu của /api/incident-labs (API: apps/api …/incidentlab/web/IncidentLabController.java). Bài nằm trong jar của
// API (apps/api/src/main/resources/incident-labs/<slug>); trang tải bằng phiên của người xem. Đáp án nguyên nhân gốc chỉ
// về sau khi đã trả lời (một lần mỗi lượt), lời giải và postmortem chỉ có trong kết quả của lượt đã xong.
export type Text = { vi: string; en: string };
export type LabLevel = "JUNIOR" | "MID" | "SENIOR";
export type Severity = "SEV1" | "SEV2" | "SEV3";

export type LabListItem = {
  slug: string;
  order: number;
  level: LabLevel;
  minutes: number;
  service: string;
  title: Text;
  summary: Text;
  severity: Severity;
  alert: Text;
  attempts: number;
  best: number | null;
  active: boolean;
  lastAt: string | null;
};

export type LabFile = { path: string; editable: boolean; content: string };
// wrong: vì sao từng lựa chọn sai không phải nguyên nhân gốc (id → lý do), chỉ có sau khi đã trả lời; API cũ chưa gửi.
export type RootCauseAnswer = { chosen: string; correct: boolean; correctOption: string; explanation: Text; wrong?: Record<string, Text> };
export type AttemptStatus = "ACTIVE" | "RESOLVED" | "ABANDONED";
export type Attempt = {
  id: string;
  slug: string;
  status: AttemptStatus;
  startedAt: string;
  // Giờ của server lúc trả lời: đồng hồ = now - startedAt rồi tự đếm ở trình duyệt (không phụ thuộc giờ máy người xem).
  now: string;
  fixedAt: string | null;
  finishedAt: string | null;
  hintsUsed: number;
  hints: Text[];
  rootCause: RootCauseAnswer | null;
  verifyRuns: number;
  score: number | null;
};

export type LabDetail = {
  slug: string;
  order: number;
  level: LabLevel;
  minutes: number;
  service: string;
  title: Text;
  summary: Text;
  alert: { title: Text; severity: Severity; startedAt: string; symptom: Text; impact: Text };
  files: LabFile[];
  checks: { id: string; title: Text }[];
  hintsTotal: number;
  rootCause: { question: Text; options: { id: string; text: Text }[] };
  attempt: Attempt | null;
};

export type MetricSeries = { id: string; label: string; values: number[] };
export type MetricPanel = { id: string; title: Text; unit: string; threshold?: number; series: MetricSeries[] };
export type Metrics = { start: string; stepSec: number; alertAt: string; incident: { from: string; to: string }; panels: MetricPanel[] };
export type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";
export type LogEntry = { ts: string; level: LogLevel; logger: string; thread: string; message: string; traceId?: string; stack?: string };
export type Telemetry = { metrics: Metrics; logs: { entries: LogEntry[] } };

export type VerifyStatus = "QUEUED" | "RUNNING" | "DONE" | "FAILED";
// path có thể là "(verify harness)" với line 0: lỗi nằm trong phần kiểm tra ẩn (thường do đổi chữ ký hàm).
export type LabDiagnostic = { path: string; line: number; severity: string; message: string };
export type CheckOutcome = { id: string; passed: boolean; detail: string; output: string; timeMs: number };
export type VerifyResult = { compiled: boolean; diagnostics: LabDiagnostic[]; compileOutput: string; checks: CheckOutcome[]; fixed: boolean };
export type Verification = { id: string; status: VerifyStatus; position: number; error: string | null; result: VerifyResult | null; attempt: Attempt };

export type Score = { total: number; rootCause: number; fix: number; time: number; hints: number };
export type LabResult = { attempt: Attempt; score: Score; postmortem: Text; solution: LabFile[]; related: { ref: string; title: Text }[] };

export const HARNESS_PATH = "(verify harness)";
