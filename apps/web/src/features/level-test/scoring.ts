import type { ViewAs } from "@/features/access/view-as";
import { localePath, type Locale } from "@/lib/i18n";

// Kiểu dữ liệu và hàm thuần của bài Kiểm tra trình độ v2 (09/12/2026). API chấm điểm và quyết cấp độ; ở đây chỉ hiển thị.
// Ngưỡng là bản sao của LevelTestRules ở API, chỉ để vẽ thang điểm và dòng "thiếu N điểm để lên …":
//   vòng 1: điểm theo độ khó (junior 1, mid 2, senior 3) trên 100; Pro: tổng = 70% vòng 1 + 30% vòng 2 (code);
//   Senior từ 75, Middle từ 45, còn lại Junior.
export type TestLevel = "junior" | "middle" | "senior";
export type QuestionLevel = "junior" | "mid" | "senior";
export type Tier = "free" | "pro";
export const LEVEL_TEST_AREAS = ["java", "concurrency", "jvm", "database", "spring", "messaging", "system-design"] as const;
export type LevelTestArea = (typeof LEVEL_TEST_AREAS)[number];

export const SENIOR_MIN_SCORE = 75;
export const MIDDLE_MIN_SCORE = 45;
export const MCQ_WEIGHT_PERCENT = 70;
// Nguồn ghi cho link chia sẻ (features/acquisition/source.ts); by = mã kết quả của người chia sẻ (API ghi người mời).
export const SHARE_REF = "leveltest";
// Đổi tab / rời cửa sổ từ lần này trở đi thì bài không được "Đã xác thực" (khớp FOCUS_LIMIT ở API).
export const FOCUS_LIMIT = 3;
// Một lần sửa code chèn từ chừng này ký tự trở lên bị ghi nhận (khớp LARGE_INSERT ở API).
export const LARGE_INSERT = 300;

export type AreaScore = { area: LevelTestArea; correct: number; total: number; percent: number };
export type CurrentQuestion = { position: number; slug: string; topic: string; level: QuestionLevel; options: number; order: number[]; servedAt: string | null; deadline: string | null };
export type CodeRound = { problem: string; startedAt: string | null; deadline: string };
export type AttemptResult = { score: number; level: TestLevel; mcqCorrect: number; mcqScore: number; codeScore: number | null; codePassed: number | null; codeTotal: number | null; verified: boolean; weakArea: AreaScore | null; seconds: number | null; weekStart: string | null };
export type Attempt = { id: string; lang: Locale; tier: Tier; status: "mcq" | "coding" | "done"; total: number; answered: number; startedAt: string; serverNow: string; secondsPerQuestion: number; current: CurrentQuestion | null; code: CodeRound | null; result: AttemptResult | null; shared: boolean };
// level / tier: enum của API (JUNIOR, PRO…); đọc qua toLevel.
export type HistoryPoint = { publicId: string; finishedAt: string; level: string; score: number; verified: boolean; tier: string };
// max: Pro Max đang chạy (bài vẫn chạy như Pro, 3 ngày một lần, huy hiệu trên hồ sơ); maxVisible: người xem thấy được Max (đã ra mắt / nhân sự). Thiếu (API cũ) = không.
export type Eligibility = { tier: Tier; canStart: boolean; nextStartAt: string | null; openAttempt: string | null; questions: number; secondsPerQuestion: number; codeMinutes: number; latest: Attempt | null; history: HistoryPoint[]; max?: boolean; maxVisible?: boolean };
// Chữ câu đang làm (route /level-test/q/<id>/): câu hỏi + 4 lựa chọn theo thứ tự đã xáo, không có vị trí đúng.
export type ShownQuestion = { position: number; title: string; question: string; options: string[] };
// reasons: lời giải thích của từng lựa chọn, theo thứ tự đã hiện (đáp án đúng vì sao đúng, lựa chọn sai vì sao sai).
export type MissedQuestion = { position: number; slug: string; topic: string; area: LevelTestArea; level: QuestionLevel; title: string; question: string; options: string[]; picked: number | null; right: number; timedOut: boolean; why: string; reasons: string[]; posts: { title: string; href: string }[] };
export type Suggestion = { slug: string; topic: string; area: LevelTestArea; level: QuestionLevel; titleVi: string; titleEn: string; free: boolean };
// Route /level-test/review/<id>/: báo cáo của API + chữ câu sai, lời giải thích, bài viết liên quan (chỉ Pro mới có).
export type Review = { attempt: Attempt; full: boolean; areas: AreaScore[]; missed: MissedQuestion[]; next: Suggestion[]; weeklyRank: number | null; postSlugs: string[] };
export type SharedResult = { id: string; lang: Locale; level: TestLevel; score: number; mcqCorrect: number; total: number; codeScore: number | null; verified: boolean; weeklyRank: number | null; finishedAt: string };
export type BoardRow = { rank: number; userId: number; username: string | null; name: string | null; avatarUrl: string | null; alias: string; publicId: string; score: number; level: string; seconds: number };
export type Board = { weekStart: string; weekEnd: string; rows: BoardRow[] };

const LEVEL_LABELS: Record<TestLevel, string> = { junior: "Junior", middle: "Middle", senior: "Senior" };

// Gói hiển thị ở trang giới thiệu: Max là Pro + quyền thêm, nên Max đang chạy thắng tier "pro". Khách (chưa có eligibility): null.
export type Plan = "free" | "pro" | "max";
export function currentPlan(eligibility: Pick<Eligibility, "tier" | "max"> | null): Plan | null {
  if (!eligibility) return null;
  if (eligibility.max) return "max";
  return eligibility.tier;
}

// Quản trị "xem với vai trò" (features/access/view-as.ts): API trả gói của tài khoản thật (nhân sự), nên giao diện vẽ gói theo
// vai trò đang giả: Thành viên = Miễn phí, Pro = Pro không Max, Pro Max = Pro + Max. Chỉ đổi chữ / thẻ, không đổi quyền ở API.
export function eligibilityAs<T extends Pick<Eligibility, "tier" | "max">>(eligibility: T, viewAs: ViewAs | null): T {
  if (!viewAs || viewAs === "guest") return eligibility;
  return { ...eligibility, tier: viewAs === "member" ? "free" : "pro", max: viewAs === "max" } as T;
}

// Thẻ "Theo gói của bạn": thêm Pro Max khi người xem thấy được Max (hoặc đang có Max, vd. được tặng trước ngày ra mắt).
export function planCards(maxVisible: boolean, current: Plan | null): Plan[] {
  return maxVisible || current === "max" ? ["free", "pro", "max"] : ["free", "pro"];
}

export function levelLabel(level: TestLevel) {
  return LEVEL_LABELS[level];
}

export function questionLevelLabel(level: QuestionLevel) {
  return level === "mid" ? "Middle" : level === "junior" ? "Junior" : "Senior";
}

// Bảng xếp hạng trả enum hoa (JUNIOR…), kết quả trả khoá thường: đưa về một dạng.
export function toLevel(value: string): TestLevel | null {
  const key = value.toLowerCase();
  return key === "junior" || key === "middle" || key === "senior" ? key : null;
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

// Đồng hồ: "mm:ss", không âm.
export function formatClock(seconds: number) {
  const value = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

// Giây còn lại tới hạn, theo giờ của API: lệch giữa đồng hồ máy và máy chủ (skewMs = giờ máy − giờ API) được trừ ra.
export function secondsUntil(deadline: string | null, nowMs: number, skewMs = 0) {
  if (!deadline) return 0;
  const end = Date.parse(deadline);
  if (!Number.isFinite(end)) return 0;
  return Math.ceil((end - (nowMs - skewMs)) / 1000);
}

// Phần còn lại của câu (0–1) cho thanh thời gian.
export function timeFraction(left: number, total: number) {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(1, left / total));
}

export function barWidth(percent: number) {
  if (!Number.isFinite(percent)) return 2;
  return Math.max(2, Math.min(100, Math.round(percent)));
}

// Thời gian làm bài cho bảng xếp hạng: "18 phút 05 giây" kiểu ngắn "18:05".
export function formatDuration(seconds: number) {
  const value = Math.max(0, Math.round(seconds));
  const hours = Math.floor(value / 3600);
  const rest = formatClock(value % 3600);
  return hours ? `${hours}:${rest}` : rest;
}

// Lần thay đổi lớn nhất của editor (số ký tự chèn vào trong một bước): dán bị chặn, nhưng vẫn đo phòng tiện ích chèn hộ.
export function insertedChars(before: string, after: string) {
  return Math.max(0, after.length - before.length);
}

// Mã kết quả công khai do API sinh (12 ký tự a-z, 2-9); kiểm trước khi gọi API hay vẽ ảnh.
export function isResultId(value: string) {
  return /^[a-z0-9]{6,16}$/.test(value);
}

export function resultPath(locale: Locale, id: string) {
  return localePath(locale, `/level-test/r/${id}/`);
}

// Link khoe kết quả: ?ref=leveltest (nguồn) và by=<mã kết quả> (người mời) để đăng ký từ link này tính cho người chia sẻ.
export function sharePath(locale: Locale, id: string) {
  return `${resultPath(locale, id)}?ref=${SHARE_REF}&by=${id}`;
}

// Lịch sử cấp độ cho biểu đồ: cũ trước, mỗi điểm là một bài đã xong.
export function historySeries(points: HistoryPoint[]) {
  return [...points]
    .sort((a, b) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt))
    .map((point) => {
      const level = toLevel(point.level) ?? "junior";
      return { publicId: point.publicId, finishedAt: point.finishedAt, score: point.score, verified: point.verified, level, step: level === "senior" ? 2 : level === "middle" ? 1 : 0 };
    });
}

// Đã tới lúc làm lại chưa: null = làm được ngay.
export function waitUntil(eligibility: Pick<Eligibility, "canStart" | "nextStartAt">, nowMs: number) {
  if (eligibility.canStart || !eligibility.nextStartAt) return null;
  const at = Date.parse(eligibility.nextStartAt);
  return Number.isFinite(at) && at > nowMs ? new Date(at) : null;
}

// Dưới mức này thì chỗ cần học là nền tảng chứ chưa phải câu phỏng vấn: màn kết quả mời về lộ trình từ số 0 (27/12/2026).
// Trắc nghiệm bốn lựa chọn, đoán bừa được khoảng 25 điểm.
export const BASICS_MAX_SCORE = 30;
export const needsBasics = (score: number) => score < BASICS_MAX_SCORE;
