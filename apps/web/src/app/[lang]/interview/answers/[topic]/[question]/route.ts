import { getInterviewTopics, getQuestionAnswer, getTopic } from "@/features/interview/server/catalog";
import { isLocale } from "@/lib/i18n";

// Đáp án đầy đủ của một câu (JSON) cho Ôn lại / Phỏng vấn thử. Câu access pro chỉ tới được đây qua proxy.ts sau khi
// phiên là Pro và lượt mở đã được ghi (hạn mức ngày), y như trang câu hỏi; thành viên thường nhận 403 pro_required.
// Render khi có người gọi rồi cache theo câu; dựng sẵn đúng một câu (Cache Components cần ít nhất một tham số).
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  const first = (await getInterviewTopics(params.lang))[0];
  const question = first && (await getTopic(params.lang, first.id))?.questions[0];
  return first && question ? [{ topic: first.id, question: question.slug }] : [];
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/interview/answers/[topic]/[question]">) {
  const { lang, topic, question } = await ctx.params;
  if (!isLocale(lang)) return Response.json({}, { status: 404 });
  const answer = await getQuestionAnswer(lang, topic, question);
  return answer ? Response.json(answer, { headers: { "Cache-Control": "private, no-store" } }) : Response.json({}, { status: 404 });
}
