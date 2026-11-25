import { getQuestionDeck } from "@/features/interview/server/catalog";
import { isLocale, locales } from "@/lib/i18n";

// Bảng tra câu hỏi cho trang Đã lưu: id → [tiêu đề, URL, slug bài]. JSON tĩnh, trang chỉ tải khi có câu đã lưu.
export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/me/saved/questions">) {
  const { lang } = await ctx.params;
  if (!isLocale(lang)) return Response.json({}, { status: 404 });
  const index: Record<string, [string, string, string]> = {};
  for (const question of await getQuestionDeck(lang)) index[question.id] = [question.title, question.href, question.post];
  return Response.json(index);
}
