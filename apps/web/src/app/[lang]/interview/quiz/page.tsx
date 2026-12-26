import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { InterviewHeader } from "@/features/interview/interview-header";
import { practiceAreas } from "@/features/interview/practice-deck";
import { getGroupSummaries, getQuestionDeck } from "@/features/interview/server/catalog";
import { QuizScreen } from "@/features/interview/quiz-screen";
import { interviewStrings } from "@/features/interview/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/quiz">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: `${interviewStrings(lang).hub.tabs.quiz}: ${interviewStrings(lang).hub.title}` } : {};
}

// Phỏng vấn, chế độ Trắc nghiệm: mỗi câu một câu hỏi 4 lựa chọn, đúng sai hiện ngay (features/interview/quiz-screen.tsx).
export default async function InterviewQuizPage({ params }: PageProps<"/[lang]/interview/quiz">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [questions, groups] = await Promise.all([getQuestionDeck(lang), getGroupSummaries(lang)]);
  return (
    <PageBody className="max-w-[52rem]">
      <InterviewHeader locale={lang} active="quiz" lead={interviewStrings(lang).quiz.lead} />
      <QuizScreen locale={lang} questions={questions} topics={practiceAreas(groups, interviewStrings(lang).hub.extended)} />
    </PageBody>
  );
}
