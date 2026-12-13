import { AWS_LABS_TAB } from "@/features/aws-labs/gate";
import { INCIDENT_LABS_TAB } from "@/features/incident-labs/gate";
import { EXERCISE_TAB_PARAM, REVIEW_PR_TAB } from "@/features/review-pr/gate";
import { localePath, type Locale } from "@/lib/i18n";

// Tab của Bài tập (/project/): Viết code · Review PR · Sự cố production · AWS lab · Dự án, nằm trong URL (?tab=review-pr,
// ?tab=incident-labs, ?tab=aws-labs, ?tab=project; Viết code là mặc định, không tham số). Review PR (08/12/2026), Sự cố
// production (11/12/2026) và AWS lab (13/12/2026) mỗi tab một cổng riêng (cờ reviewPr / incidentLabs / awsLabs của
// /api/me): chỉ hiện tab mình mở được. Không mở được tab nào trong ba tab đó: null = trang Bài tập như cũ (Luyện code rồi
// Dự án MiniWallet, không tab).
export const EXERCISE_TABS = ["code", REVIEW_PR_TAB, INCIDENT_LABS_TAB, AWS_LABS_TAB, "project"] as const;
export type ExerciseTab = (typeof EXERCISE_TABS)[number];
export type ExerciseTabAccess = { reviewPr: boolean; incidentLabs: boolean; awsLabs?: boolean };

function opens(tab: ExerciseTab, access: ExerciseTabAccess) {
  if (tab === REVIEW_PR_TAB) return access.reviewPr;
  if (tab === INCIDENT_LABS_TAB) return access.incidentLabs;
  if (tab === AWS_LABS_TAB) return access.awsLabs === true;
  return true;
}

export function visibleExerciseTabs(access: ExerciseTabAccess): ExerciseTab[] | null {
  if (!access.reviewPr && !access.incidentLabs && !access.awsLabs) return null;
  return EXERCISE_TABS.filter((tab) => opens(tab, access));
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
