// Lộ trình (trang /roadmap/, features/roadmap/roadmap-view.tsx): tám chặng của src/data/roadmap.ts, mỗi chặng
// là các bộ câu (chủ đề con trong _index.md) của những chủ đề phỏng vấn thuộc chặng, theo thứ tự học. Tiến độ = câu đã học
// (có lịch Leitner, deck.ts isLearned), cùng kho với trang chủ đề và Ôn lại: không thêm trạng thái mới.
// Phần thuần (dựng chặng → bước, tính tiến độ) ở đây để test được; dữ liệu đọc ở server/catalog.ts (getStudyTopics).
import type { QuestionLevel } from "./deck";

// Chủ đề câu hỏi phỏng vấn (src/content/interview/<lang>/<chủ đề>) của từng chặng, theo thứ tự học.
export const STAGE_INTERVIEW_TOPICS: Record<string, string[]> = {
  "java-basics": ["java-core", "oop-design"],
  dsa: ["collections-dsa"],
  "advanced-java": ["concurrency", "jvm"],
  database: ["sql-queries", "data-modeling", "transactions", "jpa-hibernate", "caching-redis"],
  spring: ["spring-boot", "web-api", "security", "testing", "automation-testing"],
  production: ["devops"],
  "system-design": ["system-design", "messaging-kafka", "microservices", "ai-llm"],
  "senior-skills": ["behavioral"],
};

export type LevelMix = Record<QuestionLevel, number>;
export type StudyLink = { title: string; href: string };
// Một bước = một bộ câu: tên, một dòng mô tả, slug câu (để đếm "đã học"), số câu theo cấp, link danh sách câu, 0–3 bài nền.
export type StudyStep = { key: string; topic: string; topicTitle: string; title: string; description: string; href: string; slugs: string[]; levels: LevelMix; posts: StudyLink[] };
export type StudyStage = { id: string; title: string; intro: string; level: QuestionLevel; levelLabel: string; color: string; steps: StudyStep[] };

// Dữ liệu vào của buildStudySteps: bộ câu của từng chủ đề (server/catalog.ts StudyTopic, kiểu viết lại để file này không đụng server).
export type StudyTopicInput = { id: string; title: string; subtopics: { id: string; title: string; description: string; slugs: string[]; levels: LevelMix; posts: string[] }[] };
type StepLinks = { setHref: (topic: string, subtopic: string) => string; post: (slug: string) => StudyLink | undefined };

// Bước của một chặng: bộ câu của từng chủ đề trong chặng, theo thứ tự chủ đề rồi thứ tự bộ trong _index.md.
// Chủ đề chưa có (hay bị ẩn hết) thì bỏ; bài nền không còn (bài ẩn, đổi slug) thì bỏ.
export function buildStudySteps(topicIds: readonly string[], topics: readonly StudyTopicInput[], links: StepLinks): StudyStep[] {
  const byId = new Map(topics.map((topic) => [topic.id, topic]));
  return topicIds.flatMap((id) => {
    const topic = byId.get(id);
    if (!topic) return [];
    return topic.subtopics
      .filter((sub) => sub.slugs.length > 0)
      .map((sub) => ({
        key: `${topic.id}/${sub.id}`,
        topic: topic.id,
        topicTitle: topic.title,
        title: sub.title,
        description: sub.description,
        href: links.setHref(topic.id, sub.id),
        slugs: sub.slugs,
        levels: sub.levels,
        posts: sub.posts.flatMap((slug) => links.post(slug) ?? []),
      }));
  });
}

// Bài nền của một bộ: các bài câu hỏi ghi ở `posts` nhiều nhất, hoà thì bài gặp trước; tối đa `limit` bài.
export function topPosts(lists: string[][], limit: number): string[] {
  const counts = new Map<string, number>();
  for (const slug of lists.flat()) counts.set(slug, (counts.get(slug) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([slug]) => slug);
}

export type StageStatus = "todo" | "doing" | "done";
export type Tally = { learned: number; total: number };
export type StageTally = Tally & { id: string; status: StageStatus };
export type NextStep = { stageId: string; stageNumber: number; step: StudyStep; learned: number };
export type StudyProgress = Tally & { stages: StageTally[]; next?: NextStep; currentId?: string };

export function stepTally(step: StudyStep, isLearned: (slug: string) => boolean): Tally {
  return { learned: step.slugs.filter(isLearned).length, total: step.slugs.length };
}

// Bước tiếp theo = bước chưa học hết đầu tiên theo thứ tự chặng → bước; chặng hiện tại là chặng chứa nó.
// Học hết thì không còn bước tiếp, không còn chặng hiện tại.
export function studyProgress(stages: readonly StudyStage[], isLearned: (slug: string) => boolean): StudyProgress {
  let next: NextStep | undefined;
  const tallies = stages.map((stage, index): StageTally => {
    let learned = 0;
    let total = 0;
    for (const step of stage.steps) {
      const tally = stepTally(step, isLearned);
      learned += tally.learned;
      total += tally.total;
      if (!next && tally.learned < tally.total) next = { stageId: stage.id, stageNumber: index + 1, step, learned: tally.learned };
    }
    const status: StageStatus = total > 0 && learned === total ? "done" : learned > 0 ? "doing" : "todo";
    return { id: stage.id, learned, total, status };
  });
  return { stages: tallies, learned: tallies.reduce((sum, item) => sum + item.learned, 0), total: tallies.reduce((sum, item) => sum + item.total, 0), next, currentId: next?.stageId };
}

// Chặng nhiều bước chỉ hiện sẵn `size` bước từ bước đang ôn (`focus`, bước chưa học hết đầu tiên); phần còn lại sau nút
// "Xem cả N bước". Chặng chỉ dài hơn khung một bước thì hiện hết (giấu một bước sau một nút không đáng). Trả về bước nào hiện.
export function stepWindow(count: number, focus: number, showAll: boolean, size = 3): boolean[] {
  const isCollapsible = count > size + 1;
  const start = Math.max(0, Math.min(focus, count - 1));
  return Array.from({ length: count }, (_, index) => showAll || !isCollapsible || (index >= start && index < start + size));
}

// Link Kiểm tra cuối chặng: /interview/mock/?stage=<id> (interview-screen.tsx đọc và lọc sẵn chủ đề của chặng).
export function stageOfMockSearch(search: string): string | undefined {
  const id = new URLSearchParams(search).get("stage") ?? "";
  return Object.hasOwn(STAGE_INTERVIEW_TOPICS, id) ? id : undefined;
}
