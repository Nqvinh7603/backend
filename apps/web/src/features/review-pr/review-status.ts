import type { ExerciseStatus } from "@/features/practice/filters";
import type { Difficulty } from "@/features/practice/types";
import type { ReviewLevel, ReviewListItem } from "./types";

// Một PR tính là xong khi điểm tốt nhất từ PASS_SCORE (tìm ra phần lớn lỗi); đã nộp mà chưa tới là "đang làm".
export const PASS_SCORE = 80;

export function reviewStatus(item: Pick<ReviewListItem, "attempts" | "best">): ExerciseStatus {
  if (item.attempts <= 0) return "todo";
  return item.best >= PASS_SCORE ? "done" : "attempted";
}

// Ba vạch cấp độ dùng chung với bài Java: Junior một vạch, Mid hai, Senior ba.
export const REVIEW_DIFFICULTY: Record<ReviewLevel, Difficulty> = { JUNIOR: "easy", MID: "medium", SENIOR: "hard" };
