import "server-only";
import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";
import { duelRoomPath, isDuelCode, playerName } from "../model";
import { duelStrings } from "../strings";
import { getDuelResult } from "./api";

// Metadata chung của trang phòng (/dau/<code>/ và /en/duel/<code>/): trận đã xong thì tiêu đề là tỉ số và og:image là thẻ
// kết quả (/card/duel/<lang>/<code>); chưa xong thì là lời mời. Không lập chỉ mục.
export async function duelRoomMetadata(locale: Locale, code: string): Promise<Metadata> {
  const t = duelStrings(locale);
  if (!isDuelCode(code)) return { robots: { index: false } };
  const result = await getDuelResult(code).catch(() => null);
  if (!result) return { title: t.title, description: t.lead, robots: { index: false, follow: false } };
  const [host, guest] = [0, 1].map((seat) => result.players.find((player) => player.seat === seat));
  const title = `${playerName(host, t.opponentFallback)} ${host?.score ?? 0} - ${guest?.score ?? 0} ${playerName(guest, t.opponentFallback)} · ${t.title}`;
  const image = absoluteUrl(`/card/duel/${locale}/${code}`);
  return {
    title,
    description: t.lead,
    robots: { index: false, follow: true },
    openGraph: { type: "website", url: absoluteUrl(duelRoomPath(locale, code)), title, description: t.lead, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description: t.lead, images: [image] },
  };
}
