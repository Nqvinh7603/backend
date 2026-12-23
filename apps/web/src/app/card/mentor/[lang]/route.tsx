import { mentorCard } from "@/features/mentor/server/mentor-card";
import { isLocale } from "@/lib/i18n";

// og:image của trang Mentor 1:1.
export async function GET(_request: Request, ctx: RouteContext<"/card/mentor/[lang]">) {
  const { lang } = await ctx.params;
  return isLocale(lang) ? mentorCard(lang) : new Response(null, { status: 404 });
}
