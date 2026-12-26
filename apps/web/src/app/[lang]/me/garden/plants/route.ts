import { groupOfTopic } from "@/features/interview/groups";
import { getQuestionDeck } from "@/features/interview/server/catalog";
import { CROP_KINDS, cropOfGroup } from "@/features/pet/garden";
import { isLocale, locales } from "@/lib/i18n";

// Bảng tra cho khung vườn: id thẻ → [tên câu hỏi, loại cây]. JSON tĩnh, trang chỉ tải khi vườn có cây.
export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/me/garden/plants">) {
  const { lang } = await ctx.params;
  if (!isLocale(lang)) return Response.json({}, { status: 404 });
  const index: Record<string, [string, number]> = {};
  for (const question of await getQuestionDeck(lang)) index[question.id] = [question.title, CROP_KINDS.indexOf(cropOfGroup(groupOfTopic(question.topic)?.id))];
  return Response.json(index);
}
