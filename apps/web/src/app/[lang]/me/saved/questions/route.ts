import { getInterviewTopics, getQuestionDeck } from "@/features/interview/server/catalog";
import { isLocale, locales } from "@/lib/i18n";

// Bảng tra câu hỏi cho trang Đã lưu: id → [tiêu đề, URL, tên chủ đề]. JSON tĩnh, trang chỉ tải khi có câu đã lưu.
export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/me/saved/questions">) {
  const { lang } = await ctx.params;
  if (!isLocale(lang)) return Response.json({}, { status: 404 });
  const [deck, topics] = await Promise.all([getQuestionDeck(lang), getInterviewTopics(lang)]);
  const topicTitles = new Map(topics.map((topic) => [topic.id, topic.title]));
  const index: Record<string, [string, string, string]> = {};
  for (const question of deck) index[question.id] = [question.title, question.href, topicTitles.get(question.topic) ?? ""];
  return Response.json(index);
}
