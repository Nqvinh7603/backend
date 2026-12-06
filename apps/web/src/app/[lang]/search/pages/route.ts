import { buildSearchItems } from "@/features/shell/server/search-items";
import { isLocale, locales } from "@/lib/i18n";

// Bài viết, chủ đề, mô phỏng, bài tập cho bảng tìm; JSON tĩnh, tải khi mở bảng lần đầu (không đi kèm mọi trang nữa).
export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/search/pages">) {
  const { lang } = await ctx.params;
  if (!isLocale(lang)) return Response.json([], { status: 404 });
  return Response.json(await buildSearchItems(lang));
}
