import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { duelRoomPath, isDuelCode } from "@/features/duel/model";
import { DuelRoomRoute } from "@/features/duel/duel-route";
import { duelRoomMetadata } from "@/features/duel/server/room-metadata";
import { isLocale } from "@/lib/i18n";

// No room is prebuilt: Cache Components needs at least one param, so an invalid code is built (always 404).
export async function generateStaticParams() {
  return [{ code: "_" }];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/duel/[code]">): Promise<Metadata> {
  const { lang, code } = await params;
  return lang === "en" ? duelRoomMetadata("en", code) : {};
}

// Quiz duel room, English (/en/duel/<code>/). The Vietnamese page lives at /dau/<code>/.
export default async function DuelRoomEnPage({ params }: PageProps<"/[lang]/duel/[code]">) {
  const { lang, code } = await params;
  if (!isLocale(lang) || !isDuelCode(code)) notFound();
  if (lang !== "en") redirect(duelRoomPath(lang, code));
  return <DuelRoomRoute locale="en" code={code} />;
}
