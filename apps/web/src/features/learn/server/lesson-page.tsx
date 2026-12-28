import "server-only";
import { notFound } from "next/navigation";
import { getTopic, questionHref } from "@/features/interview/server/catalog";
import { getPosts } from "@/features/posts/server/content";
import { getPracticeExercises } from "@/features/practice/server/catalog";
import { getSqlExercises } from "@/features/sql-practice/server/catalog";
import { localePath, type Locale } from "@/lib/i18n";
import { learnLessons, type LearnLesson } from "@shared/data/learn";
import { LessonView } from "../lesson-view";
import { neighbors } from "../path";
import type { LessonLink, LessonPractice } from "../types";
import { getLesson, getStages } from "./content";

// Một bài học, hai bản như bài viết: full (bài miễn phí, hay proxy.ts đã cho đọc) và teaser (phần đầu bài cùng bảng mời Pro).
export async function LessonPageView({ locale, slug, mode }: { locale: Locale; slug: string; mode: "full" | "teaser" }) {
  const entry = learnLessons.find((lesson) => lesson.slug === slug);
  const [lesson, stages] = await Promise.all([getLesson(locale, slug, mode), getStages(locale)]);
  const around = neighbors(stages, slug);
  if (!entry || !lesson || !around) notFound();
  const [practice, questions, posts] = await Promise.all([practiceOf(locale, entry), questionsOf(locale, entry), postsOf(locale, entry)]);
  return <LessonView locale={locale} lesson={lesson.info} parts={lesson.parts} headings={lesson.headings} lock={lesson.lock} neighbors={around} practice={practice} questions={questions} posts={posts} />;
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
