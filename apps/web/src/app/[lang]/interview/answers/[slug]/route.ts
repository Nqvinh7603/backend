import { getSetAnswers } from "@/features/interview/server/catalog";
import { getPosts } from "@/features/posts/server/content";
import { isLocale, locales } from "@/lib/i18n";

// Đáp án các câu phỏng vấn của một bài (JSON tĩnh, dựng lúc build). Ôn lại / Phỏng vấn thử tải khi mở câu của bài đó.
export async function generateStaticParams() {
  const all = await Promise.all(locales.map(async (lang) => (await getPosts(lang)).map((post) => ({ lang, slug: post.slug }))));
  return all.flat();
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/interview/answers/[slug]">) {
  const { lang, slug } = await ctx.params;
  if (!isLocale(lang)) return Response.json({}, { status: 404 });
  return Response.json(await getSetAnswers(lang, slug));
}
