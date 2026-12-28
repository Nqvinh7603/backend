import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LessonPageView } from "@/features/learn/server/lesson-page";
import { isLocale } from "@/lib/i18n";
import { learnLessons, isFreeLesson } from "@shared/data/learn";
import { generateMetadata as lessonMetadata } from "../page";

// Bản phần đầu bài của bài học Pro. proxy.ts viết lại ngầm /learn/<slug>/ sang đây cho người chưa được đọc đủ, nên thanh địa chỉ và URL
// chuẩn vẫn là của bài học; gõ thẳng /teaser/ thì proxy đưa về URL bài học.
export const ensureStatic = "navigation";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return learnLessons.filter((lesson) => !isFreeLesson(lesson.slug)).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/learn/[slug]/teaser">): Promise<Metadata> {
  return lessonMetadata({ params } as PageProps<"/[lang]/learn/[slug]">);
}

export default async function LessonTeaserPage({ params }: PageProps<"/[lang]/learn/[slug]/teaser">) {
  const { lang, slug } = await params;
  if (!isLocale(lang) || isFreeLesson(slug)) notFound();
  return <LessonPageView locale={lang} slug={slug} mode="teaser" />;
}
