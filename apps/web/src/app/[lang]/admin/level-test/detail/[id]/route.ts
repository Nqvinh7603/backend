import type { LtDetail } from "@/features/admin/level-test-admin";
import { getQuizDetails } from "@/features/interview/server/catalog";
import { asMember } from "@/features/level-test/server/api";
import { isLocale } from "@/lib/i18n";

// Một bài Kiểm tra trình độ cho ngăn chi tiết của quản trị (JSON): hỏi API bằng chính phiên của người gọi (API kiểm quyền
// analytics.read và ghi nhật ký level_test.attempt.view), rồi thêm chữ: tiêu đề, câu hỏi và các lựa chọn theo thứ tự đã hiện
// cho thành viên. Câu không còn trong nội dung thì giữ nguyên (chỉ có slug và vị trí lựa chọn). Không cache.
export async function GET(request: Request, ctx: RouteContext<"/[lang]/admin/level-test/detail/[id]">) {
  const { lang, id } = await ctx.params;
  const headers = { "Cache-Control": "private, no-store" };
  if (!isLocale(lang) || !/^\d{1,18}$/.test(id)) return Response.json({}, { status: 404, headers });
  const { status, body } = await asMember<LtDetail>(request, `/admin/level-test/attempts/${id}`);
  if (!body) return Response.json({}, { status: status === 401 || status === 403 || status === 503 ? status : 404, headers });
  const details = await getQuizDetails(body.lang === "en" ? "en" : "vi", body.questions);
  const bySlug = new Map(details.map((detail) => [detail.slug, detail]));
  const questions = body.questions.map((item) => {
    const detail = bySlug.get(item.slug);
    if (!detail) return item;
    return { ...item, title: detail.title, question: detail.quiz.question, texts: item.options.map((index) => detail.quiz.options[index] ?? "") };
  });
  return Response.json({ ...body, questions } satisfies LtDetail, { headers });
}
