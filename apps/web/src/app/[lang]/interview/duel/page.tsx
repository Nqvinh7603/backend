import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { DuelLobby } from "@/features/duel/duel-lobby";
import { duelStrings } from "@/features/duel/strings";
import { InterviewHeader } from "@/features/interview/interview-header";
import { getInterviewTopics } from "@/features/interview/server/catalog";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/duel">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: duelStrings(lang).title, robots: { index: false } } : {};
}

// Phỏng vấn, chế độ "Đấu nhanh" (12/12/2026): tạo phòng đấu 1v1 hoặc tìm đối thủ. Cổng thật ở API (cờ quiz_duel); trang
// tĩnh chỉ là khung, sảnh tải ở trình duyệt.
export default async function DuelLobbyPage({ params }: PageProps<"/[lang]/interview/duel">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const topics = await getInterviewTopics(lang);
  return (
    <PageBody className="max-w-[48rem]">
      <InterviewHeader locale={lang} active="duel" lead={duelStrings(lang).lead} />
      <DuelLobby locale={lang} topics={topics} />
    </PageBody>
  );
}
