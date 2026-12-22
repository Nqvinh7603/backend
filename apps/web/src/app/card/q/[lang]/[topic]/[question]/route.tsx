import { getTopic } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { renderCard } from "@/features/share/server/card-image";
import { TOPIC_PARTS } from "@/features/system-map/topology";
import { isLocale } from "@/lib/i18n";

// og:image của một câu phỏng vấn FREE: tên câu + chủ đề + cấp độ (chữ công khai, như trên trang xem trước cho khách).
// Câu pro hoặc không có: 404, trang câu dùng ảnh chung của site. Không đi qua proxy.ts (matcher bỏ qua /card/).
export async function GET(_request: Request, ctx: RouteContext<"/card/q/[lang]/[topic]/[question]">) {
  const { lang, topic: topicId, question: slug } = await ctx.params;
  if (!isLocale(lang)) return new Response(null, { status: 404 });
  const topic = await getTopic(lang, topicId);
  const question = topic?.questions.find((item) => item.slug === slug);
  if (!topic || !question || question.access !== "free") return new Response(null, { status: 404 });
  const text = interviewStrings(lang);
  return renderCard({ eyebrow: `${topic.title} · ${text.levels[question.level]}`, title: question.title, footer: text.share.questionFooter, parts: TOPIC_PARTS[topic.id], slots: text.share.questionSlots });
}
