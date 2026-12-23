import "server-only";
import { questionCardId } from "@/features/progress/question-ids";
import type { Locale } from "@/lib/i18n";
import type { QuestionLevel, Quiz } from "../deck";
import { getGroupSummaries, getPublicQuestionSlugs, getTopic, getTopicQuizzes, questionHref } from "./catalog";

export type TryQuestion = { id: string; group: string; groupTitle: string; level: QuestionLevel; href: string; quiz: Quiz };

// Câu cho khách trả lời ngay ở đầu trang Phỏng vấn: mỗi nhóm chủ đề một câu, dễ trước. Chỉ câu free khách đọc được và quiz đã công khai
// (cùng hai lớp chặn với bài thử nhanh). `skip`: các câu của bài thử nhanh, để trang này không lộ đáp án bài đó.
export async function getTryQuestions(locale: Locale, skip: readonly string[]): Promise<TryQuestion[]> {
  const rank = { junior: 0, mid: 1, senior: 2 } as const;
  const [groups, open] = await Promise.all([getGroupSummaries(locale), getPublicQuestionSlugs(locale)]);
  const picked = await Promise.all(
    groups.map(async (group) => {
      const pool = await Promise.all(
        group.topics.map(async ({ id: topic }) => {
          const [catalog, quizzes] = await Promise.all([getTopic(locale, topic), getTopicQuizzes(locale, topic)]);
          const slugs = new Set(open[topic]);
          return (catalog?.questions ?? []).flatMap(({ slug, level, access }) => {
            const quiz = quizzes[questionCardId(slug)];
            return access === "free" && slugs.has(slug) && !skip.includes(slug) && quiz ? [{ id: questionCardId(slug), group: group.id, groupTitle: group.title, level, href: questionHref(locale, topic, slug), quiz }] : [];
          });
        }),
      );
      return pool.flat().sort((a, b) => rank[a.level] - rank[b.level])[0];
    }),
  );
  return picked.filter((item) => item !== undefined);
}
