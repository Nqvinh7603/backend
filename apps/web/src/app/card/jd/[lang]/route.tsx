import { jdCard } from "@/features/jd/server/jd-card";
import { isLocale } from "@/lib/i18n";

// og:image của trang Dán JD.
export async function GET(_request: Request, ctx: RouteContext<"/card/jd/[lang]">) {
  const { lang } = await ctx.params;
  return isLocale(lang) ? jdCard(lang) : new Response(null, { status: 404 });
}
