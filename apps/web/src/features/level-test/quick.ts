import { questionCardId } from "@/features/progress/question-ids";
import type { Quiz } from "@/features/interview/deck";
import { localePath, type Locale } from "@/lib/i18n";
import { LEVEL_TEST_AREAS, type LevelTestArea, type QuestionLevel } from "./scoring";

// Bài thử nhanh cho khách (22/12/2026): 8 câu trắc nghiệm không cần đăng nhập, chỉ lấy từ câu free (câu trắc nghiệm của chúng
// vốn công khai ở /search/quizzes/). Mọi thứ chạy ở trình duyệt: không gọi API đề thi, không lưu bài làm ở máy chủ.
// Câu free hiện chỉ có Junior và Mid, nên bài thử chỉ ước lượng được Junior hay Middle; Senior phải làm bài 20 câu.
export const QUICK_TOTAL = 8;
// Đúng tới chừng này câu (bốn lựa chọn, đoán bừa trung bình đúng 2) thì mời học lại từ gốc.
export const QUICK_BASICS_MAX = 3;
export const quickNeedsBasics = (score: number) => score <= QUICK_BASICS_MAX;
const QUICK_MID = 5;
// Dưới chừng này câu Mid thì không đủ để nói "Middle": không có bài thử, trang giới thiệu chỉ mời đăng ký.
const QUICK_MIN_MID = 4;

export type QuickLevel = "junior" | "middle";
export type QuickCandidate = { slug: string; topic: string; level: QuestionLevel };
export type QuickQuestion = QuickCandidate & { id: string; area: LevelTestArea; quiz: Quiz };
export type QuickResult = { level: QuickLevel; score: number; strong: LevelTestArea | null; weak: LevelTestArea | null };
// Lựa chọn của từng câu theo thứ tự (vị trí trong quiz.options); SKIPPED = "Không biết".
export const SKIPPED = -1;

// Chủ đề → mảng: bản sao của LevelTestArea ở API (chủ đề ngoài bảy mảng không bao giờ được hỏi).
const AREA_TOPICS: Record<LevelTestArea, readonly string[]> = {
  java: ["java-core", "collections-dsa"],
  concurrency: ["concurrency"],
  jvm: ["jvm"],
  database: ["sql-queries", "transactions", "data-modeling"],
  spring: ["spring-boot", "jpa-hibernate", "web-api"],
  messaging: ["caching-redis", "messaging-kafka"],
  "system-design": ["system-design", "microservices"],
};
export const QUICK_TOPICS = Object.values(AREA_TOPICS).flat();

export function areaOfTopic(topic: string): LevelTestArea | null {
  return LEVEL_TEST_AREAS.find((area) => AREA_TOPICS[area].includes(topic)) ?? null;
}

// Chọn 8 câu, Junior trước rồi Mid, trải đều các mảng. Không ngẫu nhiên: ai cũng làm cùng một bộ nên điểm so được với nhau.
export function pickQuickSet<T extends QuickCandidate>(pool: readonly T[]): (T & { area: LevelTestArea })[] | null {
  const usable = pool.flatMap((item) => {
    const area = areaOfTopic(item.topic);
    return area ? [{ ...item, area }] : [];
  });
  const mid = spread(usable.filter((item) => item.level === "mid"), [], QUICK_MID);
  const junior = spread(usable.filter((item) => item.level === "junior"), mid, QUICK_TOTAL - mid.length);
  return mid.length >= QUICK_MIN_MID && junior.length + mid.length === QUICK_TOTAL ? [...junior, ...mid] : null;
}

// Mỗi lần lấy một câu của mảng đang có ít câu nhất (hoà thì theo thứ tự trong kho).
function spread<T extends { area: LevelTestArea }>(pool: T[], taken: readonly { area: LevelTestArea }[], count: number): T[] {
  const rest = [...pool];
  const picked: T[] = [];
  while (picked.length < count && rest.length > 0) {
    const used = (area: LevelTestArea) => [...taken, ...picked].filter((item) => item.area === area).length;
    const best = rest.reduce((a, b) => (used(b.area) < used(a.area) ? b : a));
    picked.push(best);
    rest.splice(rest.indexOf(best), 1);
  }
  return picked;
}

// Middle: đúng ít nhất 5/8 câu, trong đó ít nhất 3 câu Mid (đoán bừa gần như không tới). Còn lại Junior.
const MIDDLE_MIN_SCORE = 5;
const MIDDLE_MIN_MID = 3;

export function gradeQuick(questions: readonly Pick<QuickQuestion, "area" | "level" | "quiz">[], picks: readonly number[]): QuickResult {
  const right = questions.map((question, index) => picks[index] === question.quiz.answer);
  const score = right.filter(Boolean).length;
  const midRight = questions.filter((question, index) => question.level === "mid" && right[index]).length;
  const areas = LEVEL_TEST_AREAS.flatMap((area) => {
    const own = questions.flatMap((question, index) => (question.area === area ? [{ level: question.level, isRight: right[index] }] : []));
    if (own.length === 0) return [];
    // Bằng nhau về tỉ lệ thì đúng câu khó tính là mạnh hơn, sai câu dễ tính là yếu hơn.
    const rate = own.filter((item) => item.isRight).length / own.length;
    return [{ area, rate, rank: rate * 10 + (own.some((item) => item.level === "mid") ? 1 : 0) }];
  }).sort((a, b) => b.rank - a.rank);
  const strong = areas.find((item) => item.rate > 0)?.area ?? null;
  const weak = areas.findLast((item) => item.rate < 1 && item.area !== strong)?.area ?? null;
  return { level: score >= MIDDLE_MIN_SCORE && midRight >= MIDDLE_MIN_MID ? "middle" : "junior", score, strong, weak };
}

// --- link chia sẻ --------------------------------------------------------------------------------------------
// /share/level/<cấp>-<điểm>-<mảng mạnh>-<mảng yếu>/ ("none" khi không có). Chỉ nhận giá trị trong danh sách và tổ hợp mà bài
// thử ra được, nên link không chở được chữ tuỳ ý, cũng không khai được "Senior". Không có dữ liệu cá nhân.
const NONE = "none";
const AREA = [...LEVEL_TEST_AREAS, NONE].join("|");
const RESULT = new RegExp(`^(junior|middle)-([0-8])-(${AREA})-(${AREA})$`);
// Junior nhiều điểm nhất: đủ 4 câu Junior + 2 câu Mid.
const JUNIOR_MAX_SCORE = QUICK_TOTAL - QUICK_MIN_MID + MIDDLE_MIN_MID - 1;

export function formatQuickResult({ level, score, strong, weak }: QuickResult) {
  return `${level}-${score}-${strong ?? NONE}-${weak ?? NONE}`;
}

export function parseQuickResult(value: string): QuickResult | null {
  const match = RESULT.exec(value);
  if (!match) return null;
  const level = match[1] as QuickLevel;
  const score = Number(match[2]);
  const strong = match[3] === NONE ? null : (match[3] as LevelTestArea);
  const weak = match[4] === NONE ? null : (match[4] as LevelTestArea);
  if (level === "middle" ? score < MIDDLE_MIN_SCORE : score > JUNIOR_MAX_SCORE) return null;
  // Có câu đúng thì có mảng mạnh, có câu sai thì có mảng yếu, và hai mảng khác nhau.
  if ((strong !== null) !== (score > 0) || (weak !== null) !== (score < QUICK_TOTAL) || (strong !== null && strong === weak)) return null;
  return { level, score, strong, weak };
}

export function quickTestPath(locale: Locale) {
  return localePath(locale, "/level-test/quick/");
}

export function quickResultPath(locale: Locale, result: QuickResult) {
  return localePath(locale, `/share/level/${formatQuickResult(result)}/`);
}

export function quickImagePath(locale: Locale, result: QuickResult) {
  return `/card/quick-level/${locale}/${formatQuickResult(result)}`;
}

// Bài làm dở / vừa xong, giữ trong tab (sessionStorage): quay lại từ trang đăng ký hay tải lại trang không mất.
export function parseSavedPicks(raw: string | null, ids: readonly string[]): number[] {
  try {
    const value = JSON.parse(raw ?? "null") as { ids?: unknown; picks?: unknown } | null;
    if (!value || JSON.stringify(value.ids) !== JSON.stringify(ids) || !Array.isArray(value.picks) || value.picks.length > ids.length) return [];
    return value.picks.every((pick) => Number.isInteger(pick) && pick >= SKIPPED && pick <= 3) ? (value.picks as number[]) : [];
  } catch {
    return [];
  }
}

export function toQuickQuestion(item: QuickCandidate & { area: LevelTestArea }, quiz: Quiz): QuickQuestion {
  const { slug, topic, level, area } = item;
  return { id: questionCardId(slug), slug, topic, level, area, quiz };
}
