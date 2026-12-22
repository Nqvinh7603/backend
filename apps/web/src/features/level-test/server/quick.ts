import "server-only";
import { getPublicQuestionSlugs, getTopic, getTopicQuizzes } from "@/features/interview/server/catalog";
import { questionCardId } from "@/features/progress/question-ids";
import type { Locale } from "@/lib/i18n";
import { pickQuickSet, QUICK_TOPICS, toQuickQuestion, type QuickQuestion } from "../quick";

// Bộ 8 câu của bài thử nhanh. Hai lớp chặn: chỉ slug khách đọc được (free, không ẩn, không "chỉ thành viên", đã tính ghi đè ở
// trang quản trị) và chỉ quiz trong JSON trắc nghiệm công khai. Không đủ câu thì null (không mượn câu Pro).
export async function getQuickTest(locale: Locale): Promise<QuickQuestion[] | null> {
  const open = await getPublicQuestionSlugs(locale);
  const pool = await Promise.all(
    QUICK_TOPICS.map(async (topic) => {
      const [catalog, quizzes] = await Promise.all([getTopic(locale, topic), getTopicQuizzes(locale, topic)]);
      const slugs = new Set(open[topic]);
      return (catalog?.questions ?? []).flatMap(({ slug, level, access }) => {
        const quiz = quizzes[questionCardId(slug)];
        return access === "free" && slugs.has(slug) && quiz ? [{ slug, topic, level, quiz }] : [];
      });
    }),
  );
  return pickQuickSet(pool.flat())?.map((item) => toQuickQuestion(item, item.quiz)) ?? null;
}
