import { levelLabel } from "@/features/level-test/scoring";
import { getSharedResult } from "@/features/level-test/server/api";
import { levelTestStrings } from "@/features/level-test/strings";
import { renderCard } from "@/features/share/server/card-image";
import { isLocale } from "@/lib/i18n";

// og:image của link khoe kết quả Kiểm tra trình độ (/level-test/r/<id>/): nền navy SteelReed, cấp độ cỡ lớn, câu
// "Mình đạt Middle Java backend · 72/100 · Đã xác thực ✓", hạng tuần nếu có. Không có câu hỏi nào.
export async function GET(_request: Request, ctx: RouteContext<"/card/level-test/[lang]/[id]">) {
  const { lang, id } = await ctx.params;
  const result = isLocale(lang) ? await getSharedResult(id) : null;
  if (!isLocale(lang) || !result) return new Response(null, { status: 404 });
  const t = levelTestStrings(lang);
  const level = levelLabel(result.level);
  const extras = [`${result.score}/100`, result.verified ? t.verified : null, result.weeklyRank ? t.weeklyRank(result.weeklyRank) : null].filter(Boolean).join(" · ");
  return renderCard({ eyebrow: t.cardEyebrow, highlight: level, title: `${t.headline(level)} · ${extras}`, footer: t.cardFooter });
}
