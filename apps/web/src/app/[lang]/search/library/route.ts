import { libraryPosts } from "@/features/library/server/posts";
import { isLocale, locales } from "@/lib/i18n";

// Cả danh sách bài của Thư viện (lọc, tìm, sang trang ở trình duyệt); JSON tĩnh, trang /posts/ chỉ mang 24 bài đầu.
export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/search/library">) {
  const { lang } = await ctx.params;
  if (!isLocale(lang)) return Response.json([], { status: 404 });
  return Response.json(await libraryPosts(lang));
}
