import { buildAllChunks, renderSitemapIndex, SITEMAP_HEADERS } from "@/features/seo/sitemap";
import { sitemapSources } from "@/features/seo/server/sources";

// Chỉ mục sitemap: mỗi nguồn (bài viết, từ vựng, trang tĩnh…) một file con theo ngôn ngữ, xem features/seo/sitemap.ts.
// Dựng sẵn lúc build (nội dung nằm trong repo).
export async function GET() {
  return new Response(renderSitemapIndex(await buildAllChunks(sitemapSources)), { headers: SITEMAP_HEADERS });
}
