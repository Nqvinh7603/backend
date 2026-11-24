import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { InterviewHeader } from "@/features/interview/interview-header";
import { InterviewScreen } from "@/features/interview/interview-screen";
import { getInterviewCatalog, getQuestionDeck } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/mock">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: interviewStrings(lang).title } : {};
}

// Phỏng vấn, chế độ Phỏng vấn thử: chọn số câu, cấp độ, chủ đề; bấm giờ 2 phút mỗi câu rồi tự chấm 1–5.
export default async function MockInterviewPage({ params }: PageProps<"/[lang]/interview/mock">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [questions, topics] = await Promise.all([getQuestionDeck(lang), getInterviewCatalog(lang)]);
  const postTitles = Object.fromEntries(topics.flatMap((topic) => topic.sets.map((set) => [set.slug, set.title])));
  return (
    <PageBody className="max-w-[60rem]">
      <InterviewHeader locale={lang} active="mock" lead={interviewStrings(lang).body} />
      <InterviewScreen locale={lang} questions={questions} postTitles={postTitles} areas={topics.map((topic) => ({ id: topic.id, label: topic.title }))} />
    </PageBody>
  );
}
