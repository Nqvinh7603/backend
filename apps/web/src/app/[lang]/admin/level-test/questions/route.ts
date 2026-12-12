import type { LtBankPage } from "@/features/admin/level-test-admin";
import { getQuizDetails } from "@/features/interview/server/catalog";
import { asMember } from "@/features/level-test/server/api";
import { isLocale } from "@/lib/i18n";

// Một trang của tab Đề thi (JSON): hỏi GET /api/admin/level-test/bank bằng chính phiên của người gọi (API kiểm analytics.read,
// lọc, sắp, phân trang), rồi thêm chữ câu trắc nghiệm theo ngôn ngữ trang cho từng dòng. Câu không còn trong nội dung thì
// giữ nguyên (chỉ có tiêu đề từ API). Không cache.
export async function GET(request: Request, ctx: RouteContext<"/[lang]/admin/level-test/questions">) {
  const { lang } = await ctx.params;
  const headers = { "Cache-Control": "private, no-store" };
  if (!isLocale(lang)) return Response.json({}, { status: 404, headers });
  const { status, body } = await asMember<LtBankPage>(request, `/admin/level-test/bank${new URL(request.url).search}`);
  if (!body) return Response.json({}, { status: [400, 401, 403].includes(status) ? status : 503, headers });
  const details = await getQuizDetails(lang, body.items);
  const bySlug = new Map(details.map((detail) => [detail.slug, detail]));
  const items = body.items.map((item) => {
    const detail = bySlug.get(item.slug);
    return detail ? { ...item, question: detail.quiz.question } : item;
  });
  return Response.json({ ...body, items } satisfies LtBankPage, { headers });
}
