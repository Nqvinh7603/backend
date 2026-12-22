import { DAY_MS, dayKey, isDue } from "../progress/leitner";
import { isQuestionCardId } from "../progress/question-ids";
import type { Store } from "../progress/schema";
import { dayLog, streak } from "../progress/store";

// Số liệu trang Tiến độ, tính thuần từ kho (test được, không đụng trình duyệt).
export type OverviewStage = { id: string; title: string; posts: string[] };
export type OverviewLab = { slug: string; steps: number };
export type OverviewCatalog = { stages: OverviewStage[]; questionTotal: number; labs: OverviewLab[] };

// Bài coi là đã đọc khi đã đánh dấu học hoặc cuộn tới gần hết bài.
export const READ_PERCENT = 90;

export function isPostRead(store: Store, slug: string) {
  return Boolean(store.learned?.[slug]) || (store.reading[slug]?.percent ?? 0) >= READ_PERCENT;
}

export function overview(store: Store, catalog: OverviewCatalog, now: number) {
  const today = dayLog(store, 0, now);
  const days = Array.from({ length: 14 }, (_, index) => {
    const time = now - (13 - index) * DAY_MS;
    const log = store.days?.[dayKey(time)];
    return { key: dayKey(time), time, isActive: Boolean(log && (log.cards ?? 0) + (log.topics ?? 0) + (log.code ?? 0) + (log.interviews ?? 0) > 0) };
  });

  const stages = catalog.stages.map((stage) => ({ id: stage.id, title: stage.title, total: stage.posts.length, read: stage.posts.filter((slug) => isPostRead(store, slug)).length }));
  const allPosts = new Set(catalog.stages.flatMap((stage) => stage.posts));
  const postsRead = [...allPosts].filter((slug) => isPostRead(store, slug)).length;

  const schedules = Object.entries(store.cards ?? {}).filter(([id]) => isQuestionCardId(id));
  const learned = Math.min(schedules.length, catalog.questionTotal);
  const due = schedules.filter(([, schedule]) => isDue(schedule, now)).length;

  const scores = Object.values(store.interview ?? {}).map((item) => item.score);
  const average = scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 0;

  const labSteps = (slug: string) => store.labs?.[slug]?.length ?? 0;
  const labsDone = catalog.labs.filter((lab) => lab.steps > 0 && labSteps(lab.slug) >= lab.steps).length;
  const labsDoing = catalog.labs.filter((lab) => labSteps(lab.slug) > 0 && labSteps(lab.slug) < lab.steps).length;

  return {
    streak: streak(store, now),
    today: { cards: today.cards ?? 0, topics: today.topics ?? 0, interviews: today.interviews ?? 0 },
    days,
    stages,
    posts: { read: postsRead, total: allPosts.size },
    questions: { learned, total: catalog.questionTotal, due },
    mock: { count: scores.length, average },
    labs: { done: labsDone, doing: labsDoing, total: catalog.labs.length },
  };
}

export type Overview = ReturnType<typeof overview>;
