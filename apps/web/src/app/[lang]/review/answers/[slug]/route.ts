import { getPosts } from "@/features/posts/server/content";
import { getCardAnswers } from "@/features/review/server/cards";
import { isLocale, locales } from "@/lib/i18n";

// Đáp án các thẻ của một bài (JSON tĩnh, dựng lúc build). Trang Ôn thẻ / Phỏng vấn thử tải khi mở thẻ của bài đó.
export async function generateStaticParams() {
  const all = await Promise.all(locales.map(async (lang) => (await getPosts(lang)).map((post) => ({ lang, slug: post.slug }))));
  return all.flat();
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/review/answers/[slug]">) {
  const { lang, slug } = await ctx.params;
  if (!isLocale(lang)) return Response.json({}, { status: 404 });
  return Response.json(await getCardAnswers(lang, slug));
}
