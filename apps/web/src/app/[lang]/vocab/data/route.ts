import { getVocabData } from "@/features/vocab/server/vocab";
import { isLocale, locales } from "@/lib/i18n";

// Cả bộ từ vựng (thuật ngữ, câu mẫu, tên bài nguồn) cho ba tab Từ vựng; JSON tĩnh, trang tải khi mở.
export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/vocab/data">) {
  const { lang } = await ctx.params;
  if (!isLocale(lang)) return Response.json({}, { status: 404 });
  return Response.json(await getVocabData(lang));
}
