import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PathView } from "@/features/learn/path-view";
import { getStages } from "@/features/learn/server/content";
import { getNextStages } from "@/features/learn/server/next-stages";
import { learnStrings } from "@/features/learn/strings";
import { PATH_HOME } from "@/features/learn/types";
import { stages as interviewStages } from "@/features/roadmap/stages";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/roadmap">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = learnStrings(lang).path;
  return pageMetadata({ locale: lang, path: PATH_HOME, title: text.metaTitle, description: text.lead, siteName: getStrings(lang).siteTitle });
}

// Lộ trình: bảy chặng từ số 0 (src/data/learn.ts), rồi sáu chặng lên Middle và Senior (src/data/roadmap-next.ts). Lộ trình ôn phỏng vấn (tám chặng câu hỏi) ở /roadmap/interview/.
export default async function RoadmapPage({ params }: PageProps<"/[lang]/roadmap">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <PathView locale={lang} stages={await getStages(lang)} nextStages={await getNextStages(lang)} legacyIds={interviewStages.map((stage) => stage.id)} />;
}
