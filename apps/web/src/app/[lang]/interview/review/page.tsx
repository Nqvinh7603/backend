import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { InterviewHeader } from "@/features/interview/interview-header";
import { ReviewScreen } from "@/features/interview/review-screen";
import { getGroupSummaries, getQuestionDeck } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/review">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: `${interviewStrings(lang).hub.tabs.review}: ${interviewStrings(lang).hub.title}` } : {};
}

// Phỏng vấn, chế độ Ôn lại: câu đến hạn và câu chưa học theo hộp Leitner (thay cho Ôn thẻ cũ, /review/ chuyển về đây).
export default async function InterviewReviewPage({ params }: PageProps<"/[lang]/interview/review">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [questions, groups] = await Promise.all([getQuestionDeck(lang), getGroupSummaries(lang)]);
  return (
    <PageBody className="max-w-[60rem]">
      <InterviewHeader locale={lang} active="review" lead={interviewStrings(lang).review.lead} />
      <ReviewScreen locale={lang} questions={questions} topics={groups.map((group) => ({ id: group.id, label: group.title, topics: group.topics.map((topic) => topic.id) }))} />
    </PageBody>
  );
}
