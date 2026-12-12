import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { duelRoomPath, isDuelCode } from "@/features/duel/model";
import { DuelRoomRoute } from "@/features/duel/duel-route";
import { duelRoomMetadata } from "@/features/duel/server/room-metadata";
import { isLocale } from "@/lib/i18n";

// Không dựng sẵn phòng nào: Cache Components cần ít nhất một tham số nên dựng một mã không hợp lệ (luôn 404).
export async function generateStaticParams() {
  return [{ code: "_" }];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/dau/[code]">): Promise<Metadata> {
  const { lang, code } = await params;
  return lang === "vi" ? duelRoomMetadata("vi", code) : {};
}

// Phòng Đấu nhanh, bản tiếng Việt (/dau/<code>/). Bản tiếng Anh ở /en/duel/<code>/.
export default async function DuelRoomViPage({ params }: PageProps<"/[lang]/dau/[code]">) {
  const { lang, code } = await params;
  if (!isLocale(lang) || !isDuelCode(code)) notFound();
  if (lang !== "vi") redirect(duelRoomPath(lang, code));
  return <DuelRoomRoute locale="vi" code={code} />;
}
