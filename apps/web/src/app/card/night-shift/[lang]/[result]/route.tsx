import { formatLoss, parseShift, rankOf, rightAnswers, ROUND_TOTAL, SHIFT_COVER } from "@/features/night-shift/game";
import { nightStrings } from "@/features/night-shift/strings";
import { renderCard } from "@/features/share/server/card-image";
import { isLocale } from "@/lib/i18n";

// og:image của trò chơi Ca trực đêm Noel: "cover" cho trang trò chơi, còn lại là một kết quả hợp lệ (parseShift), sai thì 404.
export async function GET(_request: Request, ctx: RouteContext<"/card/night-shift/[lang]/[result]">) {
  const { lang, result: value } = await ctx.params;
  if (!isLocale(lang)) return new Response(null, { status: 404 });
  const t = nightStrings(lang);
  if (value === SHIFT_COVER) return renderCard({ eyebrow: t.title, highlight: t.imageCover, title: t.imageCoverTitle, footer: t.imageFooter });
  const result = parseShift(value);
  if (!result) return new Response(null, { status: 404 });
  const right = rightAnswers(result);
  return renderCard({ eyebrow: t.title, highlight: t.imageLoss(formatLoss(lang, result.loss)), title: `${t.score(right, ROUND_TOTAL)}. ${t.ranks[rankOf(right)]}`, footer: t.imageFooter });
}
