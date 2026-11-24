import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InterviewScreen } from "@/features/interview/interview-screen";
import { interviewStrings } from "@/features/interview/strings";
import { areaOptions } from "@/features/review/server/areas";
import { getReviewDeck } from "@/features/review/server/cards";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: interviewStrings(lang).title } : {};
}

// Chỉ các khối :::interview; tên bài chỉ gửi cho bài có câu hỏi.
export default async function InterviewPage({ params }: PageProps<"/[lang]/interview">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const deck = await getReviewDeck(lang);
  const questions = deck.cards.filter((card) => card.kind === "interview");
  const postTitles = Object.fromEntries(questions.map((card) => [card.slug, deck.postTitles[card.slug]]));
  return <InterviewScreen locale={lang} questions={questions} postTitles={postTitles} areas={areaOptions(lang, questions)} />;
}
