import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { lessonNavOf } from "@/features/learn/server/content";
import { stepNavOf } from "@/features/learn/server/next-stages";
import { getPracticeExercises } from "@/features/practice/server/catalog";
import { PracticePage } from "@/features/practice/practice-page";
import { practiceStrings } from "@/features/practice/strings";
import { isLocale } from "@/lib/i18n";
import { areaNames, type Area } from "@shared/lib/taxonomy";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getPracticeExercises(params.lang)).map((exercise) => ({ slug: exercise.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/practice/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const exercise = (await getPracticeExercises(lang)).find((item) => item.slug === slug);
  return exercise ? { title: `${exercise.title}: ${practiceStrings(lang).sectionTitle}`, description: exercise.statement.split("\n")[0].replace(/[`*]/g, "").slice(0, 160) } : {};
}

// Một bài Luyện code: đề, lời AI (bài sửa code AI), ví dụ, editor (Chạy ví dụ / Nộp bài), gợi ý, lời giải, bài trước / sau.
export default async function PracticeExercisePage({ params }: PageProps<"/[lang]/practice/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const exercises = await getPracticeExercises(lang);
  const index = exercises.findIndex((item) => item.slug === slug);
  if (index === -1) notFound();
  const exercise = exercises[index];
  return <PracticePage locale={lang} exercise={exercise} number={index + 1} total={exercises.length} prev={exercises[index - 1]} next={exercises[index + 1]} lessonNav={await lessonNavOf(lang, { java: slug })} roadmapNav={await stepNavOf(lang, slug)} topic={areaNames[exercise.topic as Area]?.[lang] ?? exercise.topic} />;
}
