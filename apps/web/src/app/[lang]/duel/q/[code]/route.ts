import { optionReason } from "@/features/interview/deck";
import { getQuizDetails } from "@/features/interview/server/catalog";
import { asMember } from "@/features/level-test/server/api";
import { isDuelCode, type DuelView, type QuestionText, type RoomTexts } from "@/features/duel/model";
import { isLocale } from "@/lib/i18n";

// Chữ câu hỏi của một phòng Đấu nhanh (JSON cho màn đấu): hỏi API bằng chính phiên người gọi (chỉ người chơi thấy câu),
// rồi thêm chữ: câu đang hỏi với 4 lựa chọn theo thứ tự API đã xáo (không bao giờ có vị trí đúng hay lời giải thích), và
// các câu đã lộ đáp án kèm lời giải thích của từng lựa chọn. API chỉ đưa câu đã lộ vào "rounds", nên route này không thể lộ đáp án sớm.
export async function GET(request: Request, ctx: RouteContext<"/[lang]/duel/q/[code]">) {
  const { lang, code } = await ctx.params;
  const headers = { "Cache-Control": "private, no-store" };
  if (!isLocale(lang) || !isDuelCode(code)) return Response.json({}, { status: 404, headers });
  const { status, body } = await asMember<DuelView>(request, `/duels/${code}`);
  if (!body || body.you === null) return Response.json({}, { status: status === 503 ? 503 : 404, headers });
  const items = [...(body.question ? [body.question] : []), ...body.rounds];
  const details = await getQuizDetails(lang, items);
  const bySlug = new Map(details.map((detail) => [detail.slug, detail]));
  const text = (index: number, slug: string, order: number[], withWhy: boolean): QuestionText | null => {
    const detail = bySlug.get(slug);
    if (!detail) return null;
    return { index, title: detail.title, question: detail.quiz.question, options: order.map((i) => detail.quiz.options[i] ?? ""), ...(withWhy ? { why: detail.quiz.why, reasons: order.map((i) => optionReason(detail.quiz, i)) } : {}) };
  };
  const current = body.question && body.phase === "QUESTION" ? text(body.question.index, body.question.slug, body.question.order, false) : null;
  const revealed = body.rounds.flatMap((round) => {
    const item = text(round.index, round.slug, round.order, true);
    return item ? [item] : [];
  });
  const result: RoomTexts = { current, revealed };
  return Response.json(result, { headers });
}
