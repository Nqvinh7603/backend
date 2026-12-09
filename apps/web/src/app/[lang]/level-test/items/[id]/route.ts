import { getQuizTexts } from "@/features/interview/server/catalog";
import { getOpenItems } from "@/features/level-test/server/api";
import { isLocale } from "@/lib/i18n";

// Chữ các câu của một lượt Kiểm tra trình độ đang làm (JSON cho trình duyệt): hỏi API nội bộ đúng các câu đã rút cho mã này,
// rồi trả câu hỏi + 4 lựa chọn, không bao giờ có vị trí đúng hay lời giải thích (API giữ đáp án và tự chấm).
// Mã lạ, lượt đã nộp hay API lỗi đều là 404. Không cache: mỗi lượt một bộ câu riêng.
export async function GET(_request: Request, ctx: RouteContext<"/[lang]/level-test/items/[id]">) {
  const { lang, id } = await ctx.params;
  const headers = { "Cache-Control": "private, no-store" };
  if (!isLocale(lang)) return Response.json({}, { status: 404, headers });
  const items = await getOpenItems(id);
  if (!items) return Response.json({}, { status: 404, headers });
  return Response.json(await getQuizTexts(lang, items), { headers });
}
