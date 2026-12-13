import type { QuestionCard } from "@/features/interview/deck";
import type { CardSchedule } from "@/features/progress/schema";
import { isQuestionCardId } from "@/features/progress/question-ids";

// "Hôm nay của bạn: 3 câu" (09/12/2026): ba câu free đúng level người mới chọn ở bước làm quen. Dùng ở bước 3 của bước làm
// quen và ở Hôm nay cho thành viên còn ít tiến độ. Phần thuần, có test.

export const PLAN_SIZE = 3;
// "Ít tiến độ": dưới chừng này câu phỏng vấn đã học thì Hôm nay đưa kế hoạch 3 câu lên trên cùng.
export const LITTLE_PROGRESS = 10;

export type PlanItem = { card: QuestionCard; isDone: boolean };

function startOfDay(now: number) {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

// Ba câu của hôm nay theo thứ tự của bộ câu: câu chưa học, hoặc câu đã chấm hôm nay (giữ chỗ, đánh dấu xong). Câu học từ
// hôm trước không chiếm chỗ (đã có lịch ôn riêng).
export function todayPlan(cards: QuestionCard[], schedules: Record<string, CardSchedule> | undefined, now: number, size = PLAN_SIZE): PlanItem[] {
  const today = startOfDay(now);
  const items: PlanItem[] = [];
  for (const card of cards) {
    if (items.length >= size) break;
    const schedule = schedules?.[card.id];
    if (!schedule) items.push({ card, isDone: false });
    else if ((schedule.at ?? 0) >= today) items.push({ card, isDone: true });
  }
  return items;
}

export function learnedQuestions(schedules: Record<string, CardSchedule> | undefined) {
  return Object.keys(schedules ?? {}).filter(isQuestionCardId).length;
}

export function hasLittleProgress(schedules: Record<string, CardSchedule> | undefined) {
  return learnedQuestions(schedules) < LITTLE_PROGRESS;
}

// ?ref=email-day1 | email-day3 (link trong email Ngày 1 / Ngày 3) → day1 | day3; ref khác → null.
export function starterMailDay(ref: string | null | undefined): "day1" | "day3" | null {
  return ref === "email-day1" ? "day1" : ref === "email-day3" ? "day3" : null;
}

// Lần trước Hôm nay có thẻ "Hôm nay của bạn" (today-plan.tsx ghi): head script đặt html[data-today-plan] trước khi vẽ để
// chỗ giữ sẵn có đúng khung thẻ đó (không layout shift khi thẻ hiện ra).
export const TODAY_PLAN_KEY = "sr-today-plan";
export const TODAY_PLAN_HEAD_SCRIPT = `try{if(localStorage.getItem("${TODAY_PLAN_KEY}")==="1")document.documentElement.dataset.todayPlan="1"}catch(e){}`;
