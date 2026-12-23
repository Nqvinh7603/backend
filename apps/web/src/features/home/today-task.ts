import type { QuestionCard, QuestionLevel } from "@/features/interview/deck";
import type { PlanView } from "@/features/plan/plan";
import { dayKey, DAY_MS, isDue } from "@/features/progress/leitner";
import { isQuestionCardId, questionCardId } from "@/features/progress/question-ids";
import type { Store } from "@/features/progress/schema";
import { dayLog } from "@/features/progress/store";
import { localePath, type Locale } from "@/lib/i18n";

// Việc hôm nay: chọn MỘT việc cho thành viên ở trang chủ (22/12/2026: 203 thành viên, chỉ 70 từng mở câu hỏi). Phần thuần, có test.
//   1. câu đến hạn ôn, tối đa REVIEW_PER_DAY câu một ngày để người bỏ lâu không bị núi thẻ chặn
//   2. đủ phần hôm nay: báo xong, `task` là việc làm thêm
//   3. việc đang dở gần nhất (bài viết, bài Java, SQL, mô phỏng, MiniWallet)
//   4. mục kế tiếp theo level và mục tiêu đã chọn ở bước làm quen
// Không bao giờ đưa mục mà người xem chưa mở được.
export const REVIEW_PER_DAY = 20;
export const DAILY_CARDS = 3;
// Bỏ quá lâu thì không còn là "đang dở".
export const UNFINISHED_DAYS = 30;

export type Goal = "two_weeks" | "one_two_months" | "learning";
export type Access = "free" | "pro" | "pro_only" | "max";
export type CatalogItem = { id: string; title: string; minutes: number; access: Access };
export type TodayCatalog = {
  // Câu theo level, câu free đứng trước.
  questions: Record<QuestionLevel, Pick<QuestionCard, "id" | "title" | "href" | "access" | "max">[]>;
  // Bài viết theo thứ tự lộ trình.
  posts: (CatalogItem & { level: QuestionLevel })[];
  exercises: CatalogItem[];
  // Khoá tiến độ của SQL là "sql:<slug>".
  sql: CatalogItem[];
  simulations: (CatalogItem & { total: number })[];
  labs: (CatalogItem & { total: number })[];
  starters: Record<QuestionLevel, { exercise: string; simulation: string }>;
};

export type TaskSource = "post" | "code" | "sql" | "simulation" | "lab";
const PATHS: Record<TaskSource, (id: string) => string> = {
  post: (id) => `/posts/${id}/`,
  code: (id) => `/practice/${id}/`,
  sql: (id) => `/practice/sql/${id.replace(/^sql:/, "")}/`,
  simulation: (id) => `/architecture/${id}/`,
  lab: (id) => `/project/${id}/`,
};
// href: đã có /en cho trang tiếng Anh.
export type TodayTask =
  | { kind: "review"; count: number }
  | { kind: "continue"; source: TaskSource; title: string; href: string; percent?: number; step?: number; total?: number }
  | { kind: "question"; title: string; href: string; day?: number; isFirst: boolean }
  | { kind: "start"; source: TaskSource; title: string; href: string; minutes: number }
  | { kind: "roadmap" };
export type TodayView = { state: "todo" | "done"; task: TodayTask };

export type TodayInput = { locale: Locale; store: Store; now: number; isPro: boolean; level: QuestionLevel; goal: Goal | null; plan: PlanView | null; catalog: TodayCatalog };

const canOpen = (access: Access | undefined, isPro: boolean) => (access ?? "free") === "free" || (isPro && access !== "max");

const questionSchedules = (store: Store) => Object.entries(store.cards ?? {}).filter(([id]) => isQuestionCardId(id));

export function dueCount(store: Store, now: number) {
  return questionSchedules(store).filter(([, schedule]) => isDue(schedule, now)).length;
}

export function learnedCount(store: Store) {
  return questionSchedules(store).length;
}

// Số câu quay lại vào ngày mai (chưa đến hạn lúc này, đến hạn trước hết ngày mai).
export function dueTomorrow(store: Store, now: number) {
  return questionSchedules(store).filter(([, schedule]) => !isDue(schedule, now) && isDue(schedule, now + DAY_MS)).length;
}

// Đủ phần hôm nay: 3 thẻ, hoặc đọc xong một bài, một lượt phỏng vấn thử, một bài tập nộp đúng.
export function isDayDone(store: Store, now: number) {
  const day = dayLog(store, 0, now);
  const solvedToday = Object.values(store.solved ?? {}).some((at) => dayKey(at) === dayKey(now));
  return day.cards >= DAILY_CARDS || day.topics > 0 || (day.interviews ?? 0) > 0 || solvedToday;
}

export function unfinishedTask({ locale, store, now, isPro, catalog }: TodayInput): TodayTask | null {
  const since = now - UNFINISHED_DAYS * DAY_MS;
  const found: { at: number; task: TodayTask }[] = [];
  const add = (at: number, item: CatalogItem, source: TaskSource, extra: { percent?: number; step?: number; total?: number } = {}) => {
    if (at >= since && canOpen(item.access, isPro)) found.push({ at, task: { kind: "continue", source, title: item.title, href: localePath(locale, PATHS[source](item.id)), ...extra } });
  };
  for (const post of catalog.posts) {
    const reading = store.reading[post.id];
    if (reading && reading.percent < 100 && !store.learned?.[post.id]) add(reading.at, post, "post", { percent: Math.round(reading.percent) });
  }
  for (const [source, items] of [["code", catalog.exercises], ["sql", catalog.sql]] as const) {
    for (const item of items) {
      const draft = store.code?.[item.id];
      if (draft && !store.solved?.[item.id]) add(draft.at, item, source);
    }
  }
  for (const flow of catalog.simulations) {
    const sim = store.sims?.[flow.id];
    if (sim && sim.step >= 2 && sim.step < flow.total) add(sim.at, flow, "simulation", { step: sim.step, total: flow.total });
  }
  if (found.length) return found.reduce((best, item) => (item.at > best.at ? item : best)).task;
  // MiniWallet không ghi giờ từng bước, nên đứng sau các việc biết giờ.
  for (const lab of catalog.labs) {
    const done = store.labs?.[lab.id]?.length ?? 0;
    if (done > 0 && done < lab.total && canOpen(lab.access, isPro)) return { kind: "continue", source: "lab", title: lab.title, href: localePath(locale, PATHS.lab(lab.id)), step: done, total: lab.total };
  }
  return null;
}

// Câu của lộ trình ôn theo ngày phỏng vấn: từ ngày đầu tới hôm nay, câu chưa xong đầu tiên mở được.
function planTask({ locale, store, plan }: TodayInput): TodayTask | null {
  if (!plan || plan.today < 1 || plan.today > plan.days) return null;
  for (const day of plan.plan) {
    if (day.day > plan.today) break;
    for (const entry of day.items) {
      if (entry.kind !== "question" || !entry.slug || entry.locked || entry.done || store.cards?.[questionCardId(entry.slug)]) continue;
      const title = (locale === "en" ? entry.titleEn : entry.titleVi) ?? entry.titleVi ?? entry.titleEn;
      if (title) return { kind: "question", title, href: localePath(locale, `/interview/${entry.topic}/${entry.slug}/`), day: plan.today, isFirst: false };
    }
  }
  return null;
}

function questionTask({ store, isPro, level, catalog }: TodayInput): TodayTask | null {
  const card = catalog.questions[level].find((item) => !store.cards?.[item.id] && canOpen(item.max ? "max" : item.access, isPro));
  return card ? { kind: "question", title: card.title, href: card.href, isFirst: learnedCount(store) === 0 } : null;
}

function postTask({ locale, store, isPro, level, catalog }: TodayInput): TodayTask | null {
  const open = catalog.posts.filter((post) => canOpen(post.access, isPro) && !store.learned?.[post.id] && (store.reading[post.id]?.percent ?? 0) < 100);
  const post = open.find((item) => item.level === level) ?? open[0];
  return post ? { kind: "start", source: "post", title: post.title, href: localePath(locale, PATHS.post(post.id)), minutes: post.minutes } : null;
}

// Còn thời gian (không phỏng vấn trong 2 tuần): sau câu đầu tiên, thử một bài code rồi một mô phỏng, mỗi thứ một lần.
function starterTask({ locale, store, isPro, level, catalog }: TodayInput): TodayTask | null {
  if (learnedCount(store) === 0) return null;
  const starter = catalog.starters[level];
  const triedCode = Object.keys(store.solved ?? {}).length > 0 || Object.keys(store.code ?? {}).length > 0;
  const triedSimulation = Object.keys(store.sims ?? {}).length > 0;
  const [source, item] = !triedCode
    ? (["code", catalog.exercises.find((entry) => entry.id === starter.exercise)] as const)
    : !triedSimulation
      ? (["simulation", catalog.simulations.find((entry) => entry.id === starter.simulation)] as const)
      : (["code", undefined] as const);
  return item && canOpen(item.access, isPro) ? { kind: "start", source, title: item.title, href: localePath(locale, PATHS[source](item.id)), minutes: item.minutes } : null;
}

export function nextTask(input: TodayInput): TodayTask {
  const planned = planTask(input);
  if (planned) return planned;
  const order =
    input.goal === "two_weeks" ? [questionTask, postTask] : input.goal === "learning" ? [postTask, questionTask] : [starterTask, questionTask, postTask];
  for (const pick of order) {
    const task = pick(input);
    if (task) return task;
  }
  return { kind: "roadmap" };
}

// `due`: nơi gọi đã tự đếm câu đến hạn đọc được (chồng thẻ ở trang chủ) thì truyền vào.
export function todayView(input: TodayInput, due = dueCount(input.store, input.now)): TodayView {
  const { store, now } = input;
  const left = Math.min(due, Math.max(0, REVIEW_PER_DAY - dayLog(store, 0, now).cards));
  if (left > 0) return { state: "todo", task: { kind: "review", count: left } };
  const task = unfinishedTask(input) ?? nextTask(input);
  return { state: isDayDone(store, now) ? "done" : "todo", task };
}
