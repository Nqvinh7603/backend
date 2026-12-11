import { INCIDENT_LABS_TAB } from "@/features/incident-labs/gate";
import { EXERCISE_TAB_PARAM, REVIEW_PR_TAB } from "@/features/review-pr/gate";
import { localePath, type Locale } from "@/lib/i18n";

// Tab của Bài tập (/project/): Viết code · Review PR · Sự cố production · Dự án, nằm trong URL (?tab=review-pr,
// ?tab=incident-labs, ?tab=project; Viết code là mặc định, không tham số). Review PR (08/12/2026) và Sự cố production
// (11/12/2026) mỗi tab một cổng riêng (cờ reviewPr / incidentLabs của /api/me, đúng cổng ở proxy): chỉ hiện tab mình mở
// được. Không mở được tab nào trong hai tab đó: null = trang Bài tập như cũ (Luyện code rồi Dự án MiniWallet, không tab).
export const EXERCISE_TABS = ["code", REVIEW_PR_TAB, INCIDENT_LABS_TAB, "project"] as const;
export type ExerciseTab = (typeof EXERCISE_TABS)[number];
export type ExerciseTabAccess = { reviewPr: boolean; incidentLabs: boolean };

export function visibleExerciseTabs(access: ExerciseTabAccess): ExerciseTab[] | null {
  if (!access.reviewPr && !access.incidentLabs) return null;
  return EXERCISE_TABS.filter((tab) => (tab === REVIEW_PR_TAB ? access.reviewPr : tab === INCIDENT_LABS_TAB ? access.incidentLabs : true));
}

export function readExerciseTab(value: string | null | undefined, access: ExerciseTabAccess): ExerciseTab | null {
  const tabs = visibleExerciseTabs(access);
  if (!tabs) return null;
  return tabs.find((tab) => tab !== "code" && tab === value) ?? "code";
}

// Đổi tab thì bỏ bộ lọc của tab kia (?track, ?kind, ?q…): mỗi tab một URL gọn, link được.
export function exerciseTabHref(locale: Locale, tab: ExerciseTab) {
  const base = localePath(locale, "/project/");
  return tab === "code" ? base : `${base}?${EXERCISE_TAB_PARAM}=${tab}`;
}
