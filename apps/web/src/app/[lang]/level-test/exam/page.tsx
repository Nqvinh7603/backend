import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExamRoom } from "@/features/level-test/exam-room";
import { levelTestStrings } from "@/features/level-test/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/level-test/exam">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: `${levelTestStrings(lang).examLabel}: ${levelTestStrings(lang).title}`, robots: { index: false, follow: false } } : {};
}

// Phòng thi Kiểm tra trình độ: lớp phủ kín màn hình trên khung app (features/level-test/exam-room.tsx).
export default async function LevelTestExamPage({ params }: PageProps<"/[lang]/level-test/exam">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <ExamRoom locale={lang} />;
}
