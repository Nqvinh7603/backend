import type { ProfileStats } from "./types";

// Phần số liệu cần mục lục của web (chặng → bài, tổng số câu): API không biết mục lục, nên trang hồ sơ ghép ở đây.
export type SummaryStage = { id: string; title: string; posts: string[] };

export function profileSummary(stats: ProfileStats, stages: SummaryStage[], questionTotal: number) {
  const read = new Set(stats.postsRead);
  const stageRows = stages.map((stage) => ({ id: stage.id, title: stage.title, total: stage.posts.length, read: stage.posts.filter((slug) => read.has(slug)).length }));
  const allPosts = new Set(stages.flatMap((stage) => stage.posts));
  return {
    stages: stageRows,
    stagesDone: stageRows.filter((stage) => stage.total > 0 && stage.read >= stage.total).length,
    stageTotal: stageRows.filter((stage) => stage.total > 0).length,
    postsRead: [...allPosts].filter((slug) => read.has(slug)).length,
    postTotal: allPosts.size,
    questionsLearned: Math.min(stats.questionsLearned, questionTotal),
    questionTotal,
    maxActivity: Math.max(1, ...stats.activity.map((day) => day.count)),
  };
}
