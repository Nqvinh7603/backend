import type { LtBankDetail } from "@/features/admin/level-test-admin";
import { getQuizDetails } from "@/features/interview/server/catalog";
import { asMember } from "@/features/level-test/server/api";
import { isLocale } from "@/lib/i18n";

// Một câu của tab Đề thi cho ngăn chi tiết (JSON): số liệu từ API (analytics.read), thêm tiêu đề, câu hỏi, 4 lựa chọn theo
// thứ tự gốc trong nội dung và lời giải thích. ?from=&to= chuyển nguyên cho API. Không cache.
export async function GET(request: Request, ctx: RouteContext<"/[lang]/admin/level-test/questions/[slug]">) {
  const { lang, slug } = await ctx.params;
  const headers = { "Cache-Control": "private, no-store" };
  if (!isLocale(lang) || !/^[a-z0-9][a-z0-9-]{0,199}$/.test(slug)) return Response.json({}, { status: 404, headers });
  const { status, body } = await asMember<LtBankDetail>(request, `/admin/level-test/bank/questions/${slug}${new URL(request.url).search}`);
  if (!body) return Response.json({}, { status: [400, 401, 403, 404].includes(status) ? status : 503, headers });
  const [detail] = await getQuizDetails(lang, [body.question]);
  const enriched: LtBankDetail = detail ? { ...body, title: detail.title, text: detail.quiz.question, options: detail.quiz.options, why: detail.quiz.why } : body;
  return Response.json(enriched, { headers });
}
