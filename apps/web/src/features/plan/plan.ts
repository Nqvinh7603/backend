// Lộ trình ôn cấp tốc (11/12/2026): thành viên nhập ngày phỏng vấn (1–30 ngày tới), API xếp câu hỏi có sẵn (và trang
// sổ tay) theo từng ngày, chủ đề yếu của bài Kiểm tra trình độ gần nhất lên trước (apps/api: StudyPlanRules). Tiến độ
// (ô đã xong) lưu ở API. Hàm thuần, dùng chung cho màn hình và test.

export type TargetLevel = "junior" | "middle" | "senior";
export const TARGET_LEVELS: readonly TargetLevel[] = ["junior", "middle", "senior"];

export const MIN_DAYS = 1;
export const MAX_DAYS = 30;
// Ước lượng thời gian: một câu ~5 phút, một trang sổ tay ~10 phút (API: 6 câu + 1 trang mỗi ngày, 30–45 phút).
export const QUESTION_MINUTES = 5;
export const NOTEBOOK_MINUTES = 10;

// GET/PUT /api/me/plan. Câu hỏi: slug, tiêu đề, cấp, access; trang sổ tay: notebook + page. locked: câu cần Pro / sổ chưa mua.
export type PlanEntry = {
  id: number;
  kind: "question" | "notebook";
  topic: string;
  slug?: string | null;
  notebook?: string | null;
  page?: string | null;
  titleVi?: string | null;
  titleEn?: string | null;
  level?: string | null;
  access?: "free" | "pro" | "pro_only" | "max" | null;
  locked: boolean;
  done: boolean;
};
export type PlanDay = { day: number; date: string; items: PlanEntry[] };
// today: số thứ tự của hôm nay trong lộ trình (0 trước ngày 1, days + 1 từ ngày phỏng vấn).
export type PlanView = {
  interviewDate: string;
  startDate: string;
  days: number;
  today: number;
  level: TargetLevel;
  focusTopics: string[];
  weakTopics: string[];
  pro: boolean;
  total: number;
  done: number;
  plan: PlanDay[];
};

// Trang sổ tay dạy nền cho một chủ đề (features/notebook/catalog.ts notebookForTopic), gửi kèm khi lập lộ trình.
export type NotebookPageRef = { topic: string; notebook: string; page: string };
// questions: đúng những câu này, theo thứ tự này (lịch xếp từ JD, features/jd), thay cho việc chọn theo chủ đề.
export type PlanRequest = { interviewDate: string; level?: TargetLevel | null; topics?: string[]; notebooks?: NotebookPageRef[]; questions?: string[] };

const pad = (n: number) => String(n).padStart(2, "0");

// "Hôm nay" theo giờ Việt Nam (API tính ngày 1 theo Asia/Ho_Chi_Minh), dạng yyyy-MM-dd.
export function vietnamToday(now: Date): string {
  const shifted = new Date(now.getTime() + 7 * 3_600_000);
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

function epochDay(day: string): number {
  const [year, month, date] = day.split("-").map(Number);
  return Math.round(Date.UTC(year, month - 1, date) / 86_400_000);
}

export function addDays(day: string, days: number): string {
  const date = new Date((epochDay(day) + days) * 86_400_000);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function daysBetween(from: string, to: string): number {
  return epochDay(to) - epochDay(from);
}

export type DateProblem = "missing" | "tooSoon" | "tooFar";

// Ngày phỏng vấn hợp lệ: từ ngày mai tới 30 ngày nữa (cùng luật với API).
export function interviewDateProblem(date: string, today: string): DateProblem | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "missing";
  const days = daysBetween(today, date);
  if (days < MIN_DAYS) return "tooSoon";
  if (days > MAX_DAYS) return "tooFar";
  return null;
}

// Đánh dấu một mục (cập nhật lạc quan trước khi API trả lời), đếm lại số đã xong.
export function withTick(plan: PlanView, id: number, done: boolean): PlanView {
  let count = 0;
  const days = plan.plan.map((day) => ({
    ...day,
    items: day.items.map((item) => {
      const next = item.id === id ? { ...item, done } : item;
      if (next.done) count++;
      return next;
    }),
  }));
  return { ...plan, plan: days, done: count };
}

export function todayOf(plan: PlanView): PlanDay | undefined {
  return plan.plan.find((day) => day.day === plan.today);
}

export function dayMinutes(day: PlanDay): number {
  return day.items.reduce((sum, item) => sum + (item.kind === "notebook" ? NOTEBOOK_MINUTES : QUESTION_MINUTES), 0);
}

export function lockedQuestions(plan: PlanView): number {
  return plan.plan.reduce((sum, day) => sum + day.items.filter((item) => item.kind === "question" && item.locked).length, 0);
}

export function percentDone(plan: PlanView): number {
  return plan.total === 0 ? 0 : Math.round((plan.done / plan.total) * 100);
}

// Ngày còn lại tới buổi phỏng vấn (0 = hôm nay phỏng vấn, âm = đã qua).
export function daysLeft(plan: PlanView, today: string): number {
  return daysBetween(today, plan.interviewDate);
}
