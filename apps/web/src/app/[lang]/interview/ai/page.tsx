import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { AiInterviewScreen } from "@/features/ai-interview/ai-interview-screen";
import { aiInterviewStrings } from "@/features/ai-interview/strings";
import { InterviewHeader } from "@/features/interview/interview-header";
import { getInterviewTopics } from "@/features/interview/server/catalog";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/ai">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: aiInterviewStrings(lang).title, robots: { index: false } } : {};
}

// Phỏng vấn, chế độ "AI chấm" (12/12/2026): gõ câu trả lời, Claude chấm theo đáp án SteelReed. Cổng thật ở API (cờ
// ai_interview, hạn mức theo gói); trang tĩnh chỉ là khung, mọi thứ còn lại tải ở trình duyệt.
export default async function AiInterviewPage({ params }: PageProps<"/[lang]/interview/ai">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const topics = await getInterviewTopics(lang);
  return (
    <PageBody className="max-w-[60rem]">
      <InterviewHeader locale={lang} active="ai" lead={aiInterviewStrings(lang).lead} />
      <AiInterviewScreen locale={lang} topics={topics} />
    </PageBody>
  );
}
