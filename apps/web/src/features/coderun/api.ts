"use client";

import { api } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";

// Bài tập chạy được (Spring Boot /api/code): phần công khai của bài, xếp hàng một lần chạy, hỏi kết quả.
// Test ẩn không bao giờ tới trình duyệt: API chỉ trả số lượng và kết quả từng test ẩn.
export type Example = { input: string; output: string };
// Tiến độ của thành viên trên một bài (bảng code_progress): lời giải mở khi đã giải, hoặc sau failedSubmitsToUnlock lần nộp
// biên dịch được mà chưa đạt. API là nơi quyết định (solutionUnlocked); giao diện chỉ hiện bộ đếm.
export type ExerciseProgress = { solved: boolean; attempted: boolean; runs: number; submits: number; failedSubmits: number; failedSubmitsToUnlock: number; solutionUnlocked: boolean };
export type ExerciseKind = "write" | "fix-ai";
export type Difficulty = "easy" | "medium" | "hard";
export type CodeExercise = {
  slug: string;
  title: string;
  statement: string;
  starter: string;
  examples: Example[];
  hiddenTests: number;
  timeLimitMs: number;
  memoryMb: number;
  solved: boolean;
  kind: ExerciseKind;
  difficulty: Difficulty;
  minutes: number;
  topic: string;
  access: "free" | "pro" | "pro_only";
  lab: string | null;
  aiClaim: string | null;
  hints: string[];
  progress: ExerciseProgress;
  // Được xếp hàng chạy không: bài free với mọi thành viên, bài pro khi có Pro hoặc còn lượt dùng thử Pro hôm nay.
  canRun: boolean;
  // Bài pro + thành viên chưa Pro: lượt dùng thử hôm nay; unlocked = bài này đã mở hôm nay (chạy tiếp không tốn lượt).
  // null / thiếu: bài free, đã Pro, hoặc API bản cũ.
  trial?: CodeTrial | null;
};
// Bài pro_only mở khi chưa có Pro: API chỉ trả tên và số liệu (không đề, code mẫu, gợi ý), nên không có gì để dựng editor.
// Dựng thì code rỗng còn bị lưu làm bản nháp và che mất code mẫu sau khi mua Pro.
export const isLockedExercise = (exercise: CodeExercise) => exercise.access === "pro_only" && !exercise.canRun;
export type CodeTrial = { used: number; limit: number; remaining: number; unlocked: boolean };
export type ExerciseSummary = { slug: string; title: string; kind: ExerciseKind; difficulty: Difficulty; minutes: number; topic: string; access: "free" | "pro" | "pro_only"; lab: string | null; solved: boolean; progress: ExerciseProgress };
export type RunMode = "RUN" | "SUBMIT";
export type RunStatus = "QUEUED" | "RUNNING" | "DONE" | "FAILED";
export type Verdict = "PASSED" | "WRONG_ANSWER" | "TIME_LIMIT" | "MEMORY_LIMIT" | "OUTPUT_LIMIT" | "RUNTIME_ERROR" | "NOT_RUN";
export type Diagnostic = { line: number; severity: "error" | "warning"; message: string };
export type GradedTest = { index: number; hidden: boolean; verdict: Verdict; timeMs: number; memoryKb: number; input: string | null; expected: string | null; stdout: string | null; stderr: string | null };
export type GradedRun = { compiled: boolean; diagnostics: Diagnostic[]; compileOutput: string; tests: GradedTest[]; passed: number; total: number; accepted: boolean };
// notes: test ẩn đã chạy và sai (theo index) → test đó thử gì. API cũ chưa gửi.
export type TestNotes = Record<string, { vi: string; en: string }>;
export type Run = { id: string; exercise: string; mode: RunMode; status: RunStatus; queuePosition: number; error: string | null; result: GradedRun | null; notes?: TestNotes | null };

export const fetchExercise = (slug: string, locale: Locale) => api<CodeExercise>(`/code/exercises/${encodeURIComponent(slug)}?locale=${locale}`);

export const fetchExercises = (locale: Locale) => api<ExerciseSummary[]>(`/code/exercises?locale=${locale}`);

// 403 solution_locked khi chưa đủ điều kiện (API kiểm, không phải giao diện).
export const fetchSolution = (slug: string) => api<{ slug: string; source: string }>(`/code/exercises/${encodeURIComponent(slug)}/solution`);

export const startRun = (exercise: string, mode: RunMode, source: string) => api<Run>("/code/runs", { method: "POST", body: { exercise, mode, source } });

export const fetchRun = (id: string) => api<Run>(`/code/runs/${encodeURIComponent(id)}`);

export const isFinished = (run: Run) => run.status === "DONE" || run.status === "FAILED";
