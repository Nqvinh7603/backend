import { getQuestionDeck } from "@/features/interview/server/catalog";
import { getStrings, isLocale, locales } from "@/lib/i18n";

// Mọi câu hỏi phỏng vấn (tiêu đề + URL riêng) cho bảng tìm kiếm; JSON tĩnh, tải khi mở bảng lần đầu.
export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/search/questions">) {
  const { lang } = await ctx.params;
  if (!isLocale(lang)) return Response.json([], { status: 404 });
  const group = getStrings(lang).web.searchQuestions;
  return Response.json((await getQuestionDeck(lang)).map((question) => ({ title: question.title, href: question.href, group, level: question.level, ...(question.access === "free" ? {} : { pro: true }), ...(question.max ? { max: true } : {}), ...(question.extended ? { extended: true } : {}) })));
}
