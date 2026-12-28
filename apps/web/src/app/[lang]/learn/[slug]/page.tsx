import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTopic, questionHref } from "@/features/interview/server/catalog";
import { LessonView } from "@/features/learn/lesson-view";
import { neighbors } from "@/features/learn/path";
import { getLesson, getStages } from "@/features/learn/server/content";
import { lessonPath, type LessonLink, type LessonPractice } from "@/features/learn/types";
import { getPosts } from "@/features/posts/server/content";
import { getPracticeExercises } from "@/features/practice/server/catalog";
import { getSqlExercises } from "@/features/sql-practice/server/catalog";
import { getStrings, isLocale, localePath, type Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";
import { learnLessons, type LearnLesson } from "@shared/data/learn";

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
  const entry = learnLessons.find((lesson) => lesson.slug === slug);
  const [lesson, stages] = await Promise.all([getLesson(lang, slug), getStages(lang)]);
  const around = neighbors(stages, slug);
  if (!entry || !lesson || !around) notFound();
  const [practice, questions, posts] = await Promise.all([practiceOf(lang, entry), questionsOf(lang, entry), postsOf(lang, entry)]);
  return <LessonView locale={lang} lesson={lesson.info} parts={lesson.parts} headings={lesson.headings} neighbors={around} practice={practice} questions={questions} posts={posts} />;
}

async function practiceOf(locale: Locale, lesson: LearnLesson): Promise<LessonPractice | null> {
  if (lesson.exercise) {
    const found = (await getPracticeExercises(locale)).find((item) => item.slug === lesson.exercise);
    return found ? { kind: "java", slug: found.slug, title: found.title, minutes: found.minutes, href: localePath(locale, `/practice/${found.slug}/`) } : null;
  }
  const found = lesson.sql ? getSqlExercises(locale).find((item) => item.slug === lesson.sql) : undefined;
  return found ? { kind: "sql", slug: found.slug, title: found.title, minutes: found.minutes, href: localePath(locale, `/practice/sql/${found.slug}/`) } : null;
}

async function questionsOf(locale: Locale, lesson: LearnLesson): Promise<LessonLink[]> {
  const links = await Promise.all(
    (lesson.questions ?? []).map(async (id) => {
      const [topicId, slug] = id.split("/");
      const question = (await getTopic(locale, topicId))?.questions.find((item) => item.slug === slug);
      return question ? [{ title: question.title, href: questionHref(locale, topicId, slug) }] : [];
    }),
  );
  return links.flat();
}

async function postsOf(locale: Locale, lesson: LearnLesson): Promise<LessonLink[]> {
  if (!lesson.posts?.length) return [];
  const posts = await getPosts(locale);
  return lesson.posts.flatMap((slug) => posts.filter((post) => post.slug === slug).map((post) => ({ title: post.title, href: localePath(locale, `/posts/${slug}/`) })));
}
