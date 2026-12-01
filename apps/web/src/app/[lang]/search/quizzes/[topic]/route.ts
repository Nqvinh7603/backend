import { getInterviewTopics, getTopicQuizzes } from "@/features/interview/server/catalog";
import { isLocale, locales } from "@/lib/i18n";

// Câu trắc nghiệm của các câu FREE trong một chủ đề (JSON tĩnh, dựng lúc build), cho tab Trắc nghiệm kể cả khi chưa đăng nhập.
// Nằm dưới /search (DATA_PREFIXES: công khai, robots chặn, không lập chỉ mục). Không có câu pro, không có đáp án đầy đủ.
export async function generateStaticParams() {
  const all = await Promise.all(locales.map(async (lang) => (await getInterviewTopics(lang)).map((topic) => ({ lang, topic: topic.id }))));
  return all.flat();
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/search/quizzes/[topic]">) {
  const { lang, topic } = await ctx.params;
  if (!isLocale(lang)) return Response.json({}, { status: 404 });
  return Response.json(await getTopicQuizzes(lang, topic));
}
