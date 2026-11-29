import { getSqlExercises, getSqlSolution } from "@/features/sql-practice/server/catalog";
import { isLocale } from "@/lib/i18n";

// Lời giải + giải thích của một bài SQL. Trang chỉ hỏi sau khi làm đúng hoặc nộp sai 3 lần (luật ở trình duyệt, như bài
// Java); bài pro chỉ tới được đây qua proxy.ts khi phiên là Pro.
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  return isLocale(params.lang) ? getSqlExercises(params.lang).map((exercise) => ({ slug: exercise.slug })) : [];
}

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/practice/sql/solution/[slug]">) {
  const { lang, slug } = await ctx.params;
  const solution = isLocale(lang) ? getSqlSolution(lang, slug) : null;
  return solution ? Response.json(solution, { headers: { "Cache-Control": "private, no-store" } }) : Response.json({}, { status: 404 });
}
