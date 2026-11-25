import { getInterviewTopics, getTopicAnswers } from "@/features/interview/server/catalog";
import { isLocale, locales } from "@/lib/i18n";

// Đáp án các câu của một chủ đề (JSON tĩnh, dựng lúc build). Ôn lại / Phỏng vấn thử tải khi mở câu của chủ đề đó.
export async function generateStaticParams() {
  const all = await Promise.all(locales.map(async (lang) => (await getInterviewTopics(lang)).map((topic) => ({ lang, topic: topic.id }))));
  return all.flat();
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/interview/answers/[topic]">) {
  const { lang, topic } = await ctx.params;
  if (!isLocale(lang)) return Response.json({}, { status: 404 });
  return Response.json(await getTopicAnswers(lang, topic));
}
