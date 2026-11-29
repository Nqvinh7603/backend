import { getSqlCheck, getSqlExercises } from "@/features/sql-practice/server/catalog";
import { isLocale } from "@/lib/i18n";

// Kết quả đúng + gợi ý của một bài SQL (JSON, trình duyệt tự chấm). Bài pro chỉ tới được đây qua proxy.ts khi phiên là Pro.
// Nội dung là JSON import sẵn nên dựng tĩnh mọi bài lúc build.
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  return isLocale(params.lang) ? getSqlExercises(params.lang).map((exercise) => ({ slug: exercise.slug })) : [];
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/practice/sql/data/[slug]">) {
  const { lang, slug } = await ctx.params;
  const check = isLocale(lang) ? getSqlCheck(lang, slug) : null;
  return check ? Response.json(check, { headers: { "Cache-Control": "private, no-store" } }) : Response.json({}, { status: 404 });
}
