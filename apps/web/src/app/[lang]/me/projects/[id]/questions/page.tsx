import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuestionsTab } from "@/features/projects/questions-tab";
import { projectStrings } from "@/features/projects/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/projects/[id]/questions">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: projectStrings(lang).title, robots: { index: false, follow: false } } : {};
}

// Hồ sơ là riêng tư, id chỉ biết lúc mở (như /invite/[token]): dựng khi có request, chấp nhận chờ; dossier-shell.tsx đổi
// tên tab theo tên hồ sơ.
export const instant = false;

// Tab "Câu sẽ bị hỏi" của một hồ sơ (dữ liệu nằm ở layout).
export default async function DossierQuestionsPage({ params }: PageProps<"/[lang]/me/projects/[id]/questions">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <QuestionsTab locale={lang} />;
}
