import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { InterviewHeader } from "@/features/interview/interview-header";
import { practiceAreas } from "@/features/interview/practice-deck";
import { getGroupSummaries, getQuestionDeck } from "@/features/interview/server/catalog";
import { SkimScreen } from "@/features/interview/skim-screen";
import { interviewStrings } from "@/features/interview/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/skim">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: `${interviewStrings(lang).hub.tabs.skim}: ${interviewStrings(lang).hub.title}` } : {};
}

// Phỏng vấn, chế độ Lướt nhanh: lướt từng câu với thẻ chốt hiện sẵn (features/interview/skim-screen.tsx).
export default async function InterviewSkimPage({ params }: PageProps<"/[lang]/interview/skim">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [questions, groups] = await Promise.all([getQuestionDeck(lang), getGroupSummaries(lang)]);
  return (
    <PageBody className="max-w-[64rem]">
      <InterviewHeader locale={lang} active="skim" lead={interviewStrings(lang).skim.lead} />
      <SkimScreen locale={lang} questions={questions} topics={practiceAreas(groups, interviewStrings(lang).hub.extended)} />
    </PageBody>
  );
}
