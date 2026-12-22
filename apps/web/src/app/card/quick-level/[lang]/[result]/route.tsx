import { parseQuickResult, QUICK_TOTAL } from "@/features/level-test/quick";
import { quickStrings } from "@/features/level-test/quick-strings";
import { levelLabel } from "@/features/level-test/scoring";
import { levelTestStrings } from "@/features/level-test/strings";
import { renderCard } from "@/features/share/server/card-image";
import { isLocale } from "@/lib/i18n";

// og:image của link chia sẻ bài thử nhanh (/share/level/<kết quả>/): chỉ giá trị trong danh sách, ghi rõ "chưa xác thực".
export async function GET(_request: Request, ctx: RouteContext<"/card/quick-level/[lang]/[result]">) {
  const { lang, result: value } = await ctx.params;
  const result = isLocale(lang) ? parseQuickResult(value) : null;
  if (!isLocale(lang) || !result) return new Response(null, { status: 404 });
  const t = quickStrings(lang);
  const strong = result.strong ? `, ${t.imageStrong(levelTestStrings(lang).areas[result.strong])}` : "";
  return renderCard({ eyebrow: t.imageEyebrow, highlight: levelLabel(result.level), title: `${t.score(result.score, QUICK_TOTAL)}${strong}`, footer: t.imageFooter });
}
