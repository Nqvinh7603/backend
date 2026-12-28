import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LessonPageView } from "@/features/learn/server/lesson-page";
import { getLesson, getStages } from "@/features/learn/server/content";
import { lessonPath } from "@/features/learn/types";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

// Slug lạ: chờ render xong mới trả, để notFound() thành 404 thật.
export const ensureStatic = "navigation";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getStages(params.lang)).flatMap((stage) => stage.lessons.map(({ slug }) => ({ slug })));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/learn/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const lesson = await getLesson(lang, slug);
  if (!lesson) return {};
  return pageMetadata({ locale: lang, path: lessonPath(slug), title: lesson.info.title, description: lesson.info.goal, siteName: getStrings(lang).siteTitle });
}

export default async function LessonPage({ params }: PageProps<"/[lang]/learn/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  return <LessonPageView locale={lang} slug={slug} mode="full" />;
}
