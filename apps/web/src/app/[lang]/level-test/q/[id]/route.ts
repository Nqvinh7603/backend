import { getQuizDetails } from "@/features/interview/server/catalog";
import type { Attempt, ShownQuestion } from "@/features/level-test/scoring";
import { asMember } from "@/features/level-test/server/api";
import { isLocale } from "@/lib/i18n";

// Chữ câu đang làm của một lượt Kiểm tra trình độ (JSON cho phòng thi): hỏi API bằng chính phiên của người gọi (chỉ chủ bài
// đọc được, đúng câu đang tính giờ), rồi trả câu hỏi + 4 lựa chọn theo thứ tự API đã xáo. Không bao giờ có vị trí đúng hay
// lời giải thích. Không cache: mỗi câu một lần, theo người.
export async function GET(request: Request, ctx: RouteContext<"/[lang]/level-test/q/[id]">) {
  const { lang, id } = await ctx.params;
  const headers = { "Cache-Control": "private, no-store" };
  if (!isLocale(lang) || !/^[a-z0-9]{6,16}$/.test(id)) return Response.json({}, { status: 404, headers });
  const { status, body } = await asMember<Attempt>(request, `/level-test/attempts/${id}`);
  if (!body) return Response.json({}, { status: status === 503 ? 503 : 404, headers });
  const current = body.current;
  if (!current) return Response.json({ attempt: body, question: null }, { headers });
  const [details] = await getQuizDetails(lang, [current]);
  const order = current.order?.length === 4 ? current.order : [0, 1, 2, 3];
  const question: ShownQuestion | null = details ? { position: current.position, title: details.title, question: details.quiz.question, options: order.map((index) => details.quiz.options[index] ?? "") } : null;
  return Response.json({ attempt: body, question }, { headers });
}
