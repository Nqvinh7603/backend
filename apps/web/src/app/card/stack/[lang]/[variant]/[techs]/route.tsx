import { renderStackCard } from "@/features/projects/server/stack-card";
import { isCardVariant, parseCardTechs } from "@/features/projects/share-card";
import { isLocale } from "@/lib/i18n";

// Ảnh khoe stack của Hồ sơ dự án và bản thử /projects/try/: /card/stack/<lang>/<wide|tall>/<mã>_<mã>…
// Chỉ nhận mã công nghệ có trong danh mục (mã lạ bị bỏ); số câu do máy chủ đếm, không lấy từ URL.
export async function GET(_request: Request, ctx: RouteContext<"/card/stack/[lang]/[variant]/[techs]">) {
  const { lang, variant, techs } = await ctx.params;
  if (!isLocale(lang) || !isCardVariant(variant)) return new Response(null, { status: 404 });
  const ids = parseCardTechs(techs);
  if (ids.length === 0) return new Response(null, { status: 404 });
  return renderStackCard(lang, variant, ids);
}
