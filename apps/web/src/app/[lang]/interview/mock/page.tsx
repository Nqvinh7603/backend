import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { InterviewHeader } from "@/features/interview/interview-header";
import { InterviewScreen } from "@/features/interview/interview-screen";
import { practiceAreas } from "@/features/interview/practice-deck";
import { getGroupSummaries, getInterviewTopics, getQuestionDeck } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { STAGE_INTERVIEW_TOPICS } from "@/features/interview/study-path";
import { stages } from "@/features/roadmap/stages";
import { roadmapStrings } from "@/features/roadmap/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/mock">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: interviewStrings(lang).title } : {};
}

// Phỏng vấn, chế độ Phỏng vấn thử: chọn số câu, cấp độ, chủ đề; bấm giờ 2 phút mỗi câu rồi tự chấm 1–5.
// ?stage=<chặng> (thẻ Kiểm tra cuối chặng ở Lộ trình): lọc sẵn chủ đề của chặng đó (đọc ở trình duyệt, trang vẫn tĩnh).
export default async function MockInterviewPage({ params }: PageProps<"/[lang]/interview/mock">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [questions, topics, groups] = await Promise.all([getQuestionDeck(lang), getInterviewTopics(lang), getGroupSummaries(lang)]);
  const topicTitles = Object.fromEntries(topics.map((topic) => [topic.id, topic.title]));
  const stageAreas = stages.map((stage, index) => ({ id: `stage:${stage.id}`, label: roadmapStrings(lang).mockOption(index + 1, stage.title[lang].replace(/^\d+\.\s*/, "")), topics: STAGE_INTERVIEW_TOPICS[stage.id] ?? [] }));
  return (
    <PageBody className="max-w-[60rem]">
      <InterviewHeader locale={lang} active="mock" lead={interviewStrings(lang).body} />
      <InterviewScreen locale={lang} questions={questions} topicTitles={topicTitles} areas={practiceAreas(groups, interviewStrings(lang).hub.extended)} stages={stageAreas} />
    </PageBody>
  );
}
