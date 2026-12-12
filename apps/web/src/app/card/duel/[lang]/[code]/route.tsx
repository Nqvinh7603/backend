import { playerName } from "@/features/duel/model";
import { getDuelResult } from "@/features/duel/server/api";
import { duelStrings } from "@/features/duel/strings";
import { renderCard } from "@/features/share/server/card-image";
import { isLocale } from "@/lib/i18n";

// og:image của link khoe kết quả Đấu nhanh (/dau/<code>/, /en/duel/<code>/): tỉ số cỡ lớn, "An thắng" / "Hoà", chủ đề.
// Tên như ở bảng xếp hạng (hoặc bí danh), không bao giờ có email.
export async function GET(_request: Request, ctx: RouteContext<"/card/duel/[lang]/[code]">) {
  const { lang, code } = await ctx.params;
  const result = isLocale(lang) ? await getDuelResult(code) : null;
  if (!isLocale(lang) || !result) return new Response(null, { status: 404 });
  const t = duelStrings(lang);
  const [host, guest] = [0, 1].map((seat) => result.players.find((player) => player.seat === seat));
  const hostName = playerName(host, t.opponentFallback);
  const guestName = playerName(guest, t.opponentFallback);
  const headline = result.winnerSeat === null ? t.draw : t.winnerLine(result.winnerSeat === 0 ? hostName : guestName);
  const topic = [result.topic, result.level ? t.levels[result.level] : null].filter(Boolean).join(" · ");
  return renderCard({
    eyebrow: t.cardEyebrow,
    highlight: `${host?.score ?? 0} - ${guest?.score ?? 0}`,
    title: `${hostName} vs ${guestName} · ${headline}${topic ? ` · ${topic}` : ""}`,
    footer: t.cardFooter,
  });
}
