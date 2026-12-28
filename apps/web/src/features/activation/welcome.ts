import type { Locale } from "@/lib/i18n";
import { FIRST_LESSON_PATH } from "@/features/learn/types";
import type { StepKey } from "./onboarding";

// Bước chào mừng /welcome/ (05/12/2026, kế hoạch kích hoạt): người mới chọn "đang ôn cho level nào", rồi thấy ba việc cụ thể
// cho level đó, mỗi việc một link thẳng tới mục. Mọi mục đều MIỄN PHÍ (PR #209 đưa phần lớn nội dung sang Pro):
//   answer      một câu phỏng vấn access: free (có thẻ chốt 30 giây)        src/content/interview/*/…
//   code        một bài code access=free, difficulty=easy                    apps/api/src/main/resources/exercises/…
//   simulation  một mô phỏng (mô phỏng mở cho mọi thành viên)                src/data/architecture.ts
// Kho chưa có câu Senior nào free: Senior nhận câu mid free khó nhất (bẫy @Transactional), đi cùng bài và mô phỏng Senior.
// Ba khoá answer / code / simulation trùng ba bước của danh sách "Bắt đầu", nên xong một việc ở đây là xong một bước ở đó.
export type Level = "junior" | "middle" | "senior";
export const LEVELS: Level[] = ["junior", "middle", "senior"];
// Mục tiêu (bước 1 của bước làm quen, 09/12/2026): phỏng vấn trong 2 tuần | trong 1–2 tháng | chỉ học thêm.
export type Goal = "two_weeks" | "one_two_months" | "learning";
export const GOALS: Goal[] = ["two_weeks", "one_two_months", "learning"];

export function isGoal(value: unknown): value is Goal {
  return value === "two_weeks" || value === "one_two_months" || value === "learning";
}

// "Mới bắt đầu" (27/12/2026): người chưa viết được code. API chỉ biết junior | middle | senior nên lưu junior + "chỉ học thêm",
// bỏ qua thẻ phỏng vấn và đưa thẳng tới bài đầu của lộ trình.
export type Choice = "new" | Level;
export const CHOICES: Choice[] = ["new", ...LEVELS];
export const NEW_LEARNER: { level: Level; goal: Goal } = { level: "junior", goal: "learning" };

// Đích sau bước làm quen khi không có ?next=: người mới bắt đầu vào bài đầu tiên; bỏ qua hay đã có nền thì về Hôm nay.
export const welcomeExit = (isNew: boolean, isSkipped: boolean) => (isNew && !isSkipped ? FIRST_LESSON_PATH : "/");

export type Starter = { key: StepKey; path: string; title: Record<Locale, string>; meta: Record<Locale, string> };

const q = (topic: string, slug: string) => `/interview/${topic}/${slug}/`;

export const STARTERS_BY_LEVEL: Record<Level, Starter[]> = {
  junior: [
    { key: "answer", path: q("caching-redis", "cache-aside-pattern"), title: { vi: "Cache-aside hoạt động thế nào và vì sao cache hit rate quan trọng?", en: "How does cache-aside work, and why does cache hit rate matter?" }, meta: { vi: "Câu phỏng vấn, thẻ chốt 30 giây", en: "Interview question, 30-second card" } },
    { key: "code", path: "/practice/sua-ai-hashmap-key-thieu-hashcode/", title: { vi: "Khoá HashMap thiếu hashCode", en: "A HashMap key without hashCode" }, meta: { vi: "Bài code dễ, 10 phút", en: "Easy exercise, 10 min" } },
    { key: "simulation", path: "/architecture/cache-aside/", title: { vi: "Cache-aside: đọc số dư qua Redis", en: "Cache-aside: reading the balance through Redis" }, meta: { vi: "Mô phỏng từng bước", en: "Step-by-step simulation" } },
  ],
  middle: [
    { key: "answer", path: q("collections-dsa", "hashmap-internals"), title: { vi: "HashMap trong Java 8+ hoạt động bên trong như thế nào?", en: "How does HashMap work internally in Java 8+?" }, meta: { vi: "Câu phỏng vấn, thẻ chốt 30 giây", en: "Interview question, 30-second card" } },
    { key: "code", path: "/practice/sua-ai-bigdecimal-equals/", title: { vi: "Đối soát hoá đơn: BigDecimal equals hay compareTo", en: "Invoice reconciliation: BigDecimal equals vs compareTo" }, meta: { vi: "Bài code dễ, 10 phút", en: "Easy exercise, 10 min" } },
    { key: "simulation", path: "/architecture/kafka-consumer-group/", title: { vi: "Kafka: partition, consumer group và offset", en: "Kafka: partitions, consumer groups and offsets" }, meta: { vi: "Mô phỏng từng bước", en: "Step-by-step simulation" } },
  ],
  senior: [
    { key: "answer", path: q("transactions", "transactional-self-invocation-rollback-rules"), title: { vi: "Cạm bẫy của @Transactional: self-invocation, checked exception, readOnly, timeout", en: "@Transactional pitfalls: self-invocation, checked exceptions, readOnly, timeout" }, meta: { vi: "Câu phỏng vấn, thẻ chốt 30 giây", en: "Interview question, 30-second card" } },
    { key: "code", path: "/practice/sua-ai-phan-trang-lech-mot/", title: { vi: "Phân trang: trang cuối biến mất", en: "Pagination: the last page disappears" }, meta: { vi: "Bài code dễ, 10 phút", en: "Easy exercise, 10 min" } },
    { key: "simulation", path: "/architecture/outbox/", title: { vi: "Transactional outbox sang Kafka", en: "Transactional outbox to Kafka" }, meta: { vi: "Mô phỏng từng bước", en: "Step-by-step simulation" } },
  ],
};

export function isLevel(value: unknown): value is Level {
  return value === "junior" || value === "middle" || value === "senior";
}

export function startersFor(level: Level): Starter[] {
  return STARTERS_BY_LEVEL[level];
}

// Link của một bước "Bắt đầu" theo level đã chọn; chưa chọn (hay API cũ) thì mục mặc định của danh sách.
export function starterPath(step: StepKey, level: string | null | undefined, fallback: Record<StepKey, string>) {
  if (!isLevel(level)) return fallback[step];
  return STARTERS_BY_LEVEL[level].find((starter) => starter.key === step)?.path ?? fallback[step];
}
