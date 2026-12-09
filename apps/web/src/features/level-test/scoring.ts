import { localePath, type Locale } from "@/lib/i18n";

// Kiểu dữ liệu và hàm thuần của bài Kiểm tra trình độ (API chấm điểm, ở đây chỉ hiển thị). Ngưỡng cấp độ là bản sao của
// LevelTestRules ở API (điểm theo độ khó: junior 1, mid 2, senior 3; Senior từ 75, Middle từ 45 trên 100), chỉ để
// hiện dòng "thiếu N điểm để lên …"; cấp độ thật luôn do API trả về.
export type TestLevel = "junior" | "middle" | "senior";
export type QuestionLevel = "junior" | "mid" | "senior";
export const LEVEL_TEST_AREAS = ["java", "concurrency", "jvm", "database", "spring", "messaging", "system-design"] as const;
export type LevelTestArea = (typeof LEVEL_TEST_AREAS)[number];

export const SENIOR_MIN_SCORE = 75;
export const MIDDLE_MIN_SCORE = 45;
// Nguồn ghi cho link chia sẻ (features/acquisition/source.ts): đăng ký từ link này hiện ở trang Nguồn với tên "leveltest".
export const SHARE_REF = "leveltest";

export type AreaScore = { area: LevelTestArea; correct: number; total: number; percent: number };
export type MissedQuestion = { slug: string; topic: string; area: LevelTestArea; level: QuestionLevel; titleVi: string; titleEn: string; skipped: boolean };
export type SuggestedQuestion = { slug: string; topic: string; area: LevelTestArea; level: QuestionLevel; titleVi: string; titleEn: string; free: boolean };
export type LevelTestResult = { correct: number; total: number; score: number; level: TestLevel; weakArea: AreaScore | null; full: boolean; claimable: boolean; areas: AreaScore[]; missed: MissedQuestion[]; next: SuggestedQuestion[] };
export type AttemptItem = { slug: string; topic: string; area: LevelTestArea; level: QuestionLevel };
// GET /api/level-test/attempts/current: items chỉ có khi đang làm (không bao giờ có đáp án), result chỉ có khi đã nộp.
export type Attempt = { id: string; lang: Locale; startedAt: string; finishedAt: string | null; minutes: number; total: number; shared: boolean; items: AttemptItem[]; result: LevelTestResult | null };
// Câu hỏi đang làm (route /level-test/items/): chữ câu hỏi và 4 lựa chọn, không có vị trí đúng.
export type TestQuestion = { slug: string; topic: string; level: QuestionLevel; title: string; question: string; options: string[] };
// GET /api/level-test/results/<id>: trang chia sẻ chỉ có cấp độ và điểm.
export type SharedResult = { id: string; lang: Locale; level: TestLevel; correct: number; total: number; score: number; finishedAt: string };

const LEVEL_LABELS: Record<TestLevel, string> = { junior: "Junior", middle: "Middle", senior: "Senior" };

export function levelLabel(level: TestLevel) {
  return LEVEL_LABELS[level];
}

export function isTestLevel(value: unknown): value is TestLevel {
  return value === "junior" || value === "middle" || value === "senior";
}

// Cấp kế tiếp và số điểm còn thiếu (Senior thì không còn gì).
export function pointsToNext(score: number): { level: TestLevel; points: number } | null {
  if (score >= SENIOR_MIN_SCORE) return null;
  if (score >= MIDDLE_MIN_SCORE) return { level: "senior", points: SENIOR_MIN_SCORE - score };
  return { level: "middle", points: MIDDLE_MIN_SCORE - Math.max(0, score) };
}

// Đồng hồ mềm: "mm:ss", không âm.
export function formatClock(seconds: number) {
  const value = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

// Giây còn lại của bài (âm = đã quá giờ; bài không bị dừng).
export function secondsLeft(startedAt: string, minutes: number, now: number) {
  const started = Date.parse(startedAt);
  if (!Number.isFinite(started)) return minutes * 60;
  return Math.round((started + minutes * 60_000 - now) / 1000);
}

// Bề ngang thanh điểm một mảng: 0–100, giữ một vạch mỏng cho 0% để thanh vẫn thấy được.
export function barWidth(percent: number) {
  if (!Number.isFinite(percent)) return 2;
  return Math.max(2, Math.min(100, Math.round(percent)));
}

export function answeredCount(picks: Record<string, number | null | undefined>, items: { slug: string }[]) {
  return items.filter((item) => typeof picks[item.slug] === "number").length;
}

// Thân POST finish: mọi câu đã rút, câu bỏ qua là null.
export function finishBody(items: { slug: string }[], picks: Record<string, number | null | undefined>, seconds: number) {
  return { seconds: Math.max(0, Math.round(seconds)), answers: items.map((item) => ({ slug: item.slug, pick: typeof picks[item.slug] === "number" ? picks[item.slug] : null })) };
}

// Mã kết quả công khai do API sinh (12 ký tự a-z, 2-9); kiểm trước khi gọi API hay vẽ ảnh.
export function isResultId(value: string) {
  return /^[a-z0-9]{6,16}$/.test(value);
}

export function resultPath(locale: Locale, id: string) {
  return localePath(locale, `/level-test/r/${id}/`);
}

// Link khoe kết quả: kèm ?ref=leveltest để người mới vào từ link này được ghi nguồn.
export function sharePath(locale: Locale, id: string) {
  return `${resultPath(locale, id)}?ref=${SHARE_REF}`;
}
