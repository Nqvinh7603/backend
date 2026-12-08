import { EXERCISE_TAB_PARAM, REVIEW_PR_TAB } from "@/features/review-pr/gate";
import { localePath, type Locale } from "@/lib/i18n";

// Tab của Bài tập (/project/, 08/12/2026): Viết code · Review PR · Dự án, nằm trong URL (?tab=review-pr, ?tab=project;
// Viết code là mặc định, không tham số). Chỉ người qua cổng Review PR (cờ reviewPr của /api/me, đúng cổng ở proxy) mới
// có tab; mọi người khác: null = trang Bài tập như cũ (Luyện code rồi Dự án MiniWallet, không tab, không gợi ý).
export const EXERCISE_TABS = ["code", REVIEW_PR_TAB, "project"] as const;
export type ExerciseTab = (typeof EXERCISE_TABS)[number];

export function readExerciseTab(value: string | null | undefined, canReviewPr: boolean): ExerciseTab | null {
  if (!canReviewPr) return null;
  return EXERCISE_TABS.find((tab) => tab !== "code" && tab === value) ?? "code";
}

// Đổi tab thì bỏ bộ lọc của tab kia (?track, ?kind, ?q…): mỗi tab một URL gọn, link được.
export function exerciseTabHref(locale: Locale, tab: ExerciseTab) {
  const base = localePath(locale, "/project/");
  return tab === "code" ? base : `${base}?${EXERCISE_TAB_PARAM}=${tab}`;
}
