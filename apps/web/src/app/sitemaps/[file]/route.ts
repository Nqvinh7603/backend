import { buildAllChunks, renderUrlset, SITEMAP_HEADERS } from "@/features/seo/sitemap";
import { sitemapSources } from "@/features/seo/server/sources";

// Một file con của sitemap (vd. /sitemaps/posts-en-1.xml). Tên file liệt kê ở /sitemap.xml; tên lạ trả 404.

export async function generateStaticParams() {
  return (await buildAllChunks(sitemapSources)).map((chunk) => ({ file: chunk.file }));
}

export async function GET(_request: Request, ctx: RouteContext<"/sitemaps/[file]">) {
  const { file } = await ctx.params;
  const chunk = (await buildAllChunks(sitemapSources)).find((item) => item.file === file);
  if (!chunk) return new Response("Not found", { status: 404 });
  return new Response(renderUrlset(chunk.urls), { headers: SITEMAP_HEADERS });
}
