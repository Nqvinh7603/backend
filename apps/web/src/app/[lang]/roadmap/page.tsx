import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { getInterviewTopics, questionHref } from "@/features/interview/server/catalog";
import { getAllLabs } from "@/features/labs/server/labs";
import { coverTheme } from "@/features/posts/covers";
import { getPosts } from "@/features/posts/server/content";
import type { PathStage } from "@/features/roadmap/path";
import { exercisesByStage } from "@/features/roadmap/exercises";
import { RoadmapView } from "@/features/roadmap/roadmap-view";
import { STAGE_INTERVIEW_TOPICS } from "@/features/roadmap/interview-topics";
import { stages } from "@/features/roadmap/stages";
import { roadmapStrings } from "@/features/roadmap/strings";
import { getStrings, isLocale, localePath, type Locale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/roadmap">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.roadmap, description: roadmapStrings(lang).lead } : {};
}

// Lộ trình: một dòng tiến độ + nút Học tiếp, rồi tám chặng xếp dọc (chỉ chặng đang học mở sẵn).
// Chỉ gửi xuống trình duyệt những gì trang vẽ: tên, mục tiêu, màu chặng, và slug/tên/phút của từng bài.
export default async function RoadmapPage({ params }: PageProps<"/[lang]/roadmap">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const path = await roadmapPath(lang);

  return (
    <PageBody className="max-w-[52rem]">
      <PageHeader title={strings.web.menu.roadmap} lead={roadmapStrings(lang).lead} />
      <RoadmapView locale={lang} stages={path} />
    </PageBody>
  );
}

async function roadmapPath(locale: Locale): Promise<PathStage[]> {
  const [posts, topics, labs] = await Promise.all([getPosts(locale), getInterviewTopics(locale), getAllLabs(locale)]);
  const exercises = exercisesByStage(labs);
  const levels = getStrings(locale).levels;
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  const topicTitle = new Map(topics.map((topic) => [topic.id, topic.title]));
  return stages.map((stage) => ({
    id: stage.id,
    title: stage.title[locale].replace(/^\d+\.\s*/, ""),
    goal: stage.goal[locale],
    level: stage.level,
    levelLabel: levels[stage.level],
    color: coverTheme(stage.id).bg,
    groups: stage.nodes.map((node) => ({
      title: node.title[locale],
      posts: node.posts.flatMap((slug) => {
        const post = bySlug.get(slug);
        return post ? [{ slug, title: post.title, minutes: post.minutes }] : [];
      }),
    })),
    topics: (STAGE_INTERVIEW_TOPICS[stage.id] ?? []).flatMap((id) => {
      const title = topicTitle.get(id);
      return title ? [{ title, href: questionHref(locale, id) }] : [];
    }),
    exercises: (exercises.get(stage.id) ?? []).map((lab) => ({ title: lab.task || lab.title, number: lab.number, href: localePath(locale, `/project/${lab.slug}/`) })),
  }));
}
