import "server-only";
import type { HeroQuestion } from "@/features/home/break-it";
import { HERO_SCENES } from "@/features/home/hero";
import { getQuestionPage, questionHref } from "@/features/interview/server/catalog";
import { splitShortAnswer } from "@/features/interview/short-answer";
import { interviewStrings } from "@/features/interview/strings";
import type { Locale } from "@/lib/i18n";

// Bốn câu miễn phí của hero trang chủ. Câu bị ẩn, đổi sang Pro hay lệch khuôn thì bỏ khỏi hero (câu Pro không bao giờ lộ 3 ý ở đây).
export async function getHeroQuestions(locale: Locale): Promise<HeroQuestion[]> {
  const found = await Promise.all(
    HERO_SCENES.map(async ({ scene, topic, slug }) => {
      const data = await getQuestionPage(locale, topic, slug);
      const short = data && data.question.access === "free" ? splitShortAnswer(data.answer.short) : null;
      if (!data || !short) return [];
      const level = data.question.level;
      return [{ scene, href: questionHref(locale, topic, slug), title: data.question.title, topic: { id: data.topic.id, title: data.topic.title }, level: { id: level, label: interviewStrings(locale).levels[level] }, label: short.label, points: short.points }];
    }),
  );
  return found.flat();
}
