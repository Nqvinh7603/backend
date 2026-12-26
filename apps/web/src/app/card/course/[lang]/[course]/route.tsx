import { isCourseSlug } from "@/features/course/gate";
import { courseCard } from "@/features/course/server/course-card";
import { isLocale } from "@/lib/i18n";

// og:image của một khoá học.
export async function GET(_request: Request, ctx: RouteContext<"/card/course/[lang]/[course]">) {
  const { lang, course } = await ctx.params;
  return isLocale(lang) && isCourseSlug(course) ? courseCard(lang, course) : new Response(null, { status: 404 });
}
