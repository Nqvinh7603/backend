import { renderYearImage } from "@/features/year-2026/server/year-image";
import { isImageFormat, parseYear, YEAR_COVER } from "@/features/year-2026/year";
import { isLocale } from "@/lib/i18n";

// Ảnh của trò "Năm 2026": /card/nam-2026/<vi|en>/<og|post>/<kết quả hoặc cover>. Kết quả sai thì 404.
export async function GET(_request: Request, ctx: RouteContext<"/card/nam-2026/[lang]/[format]/[result]">) {
  const { lang, format, result } = await ctx.params;
  if (!isLocale(lang) || !isImageFormat(format)) return new Response(null, { status: 404 });
  const mask = result === YEAR_COVER ? null : parseYear(result);
  if (mask === null && result !== YEAR_COVER) return new Response(null, { status: 404 });
  return renderYearImage(lang, format, mask);
}
