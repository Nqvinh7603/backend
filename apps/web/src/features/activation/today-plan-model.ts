import type { QuestionCard } from "@/features/interview/deck";
import type { CardSchedule } from "@/features/progress/schema";

// "Hôm nay của bạn: 3 câu" (09/12/2026): ba câu free đúng level người mới chọn ở bước làm quen. Dùng ở bước 3 của bước làm
// quen (Hôm nay chọn việc bằng features/home/today-task.ts). Phần thuần, có test.

export const PLAN_SIZE = 3;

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

// ?ref=email-day1 | email-day3 (link trong email Ngày 1 / Ngày 3) → day1 | day3; ref khác → null.
export function starterMailDay(ref: string | null | undefined): "day1" | "day3" | null {
  return ref === "email-day1" ? "day1" : ref === "email-day3" ? "day3" : null;
}
