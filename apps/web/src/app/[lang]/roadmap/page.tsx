import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { getInterviewTopics, getPostInterviewLinks, questionHref, type PostInterviewLinks } from "@/features/interview/server/catalog";
import { getAllLabs } from "@/features/labs/server/labs";
import { coverTheme } from "@/features/posts/covers";
import { getPosts } from "@/features/posts/server/content";
import type { NodeLink, PathStage } from "@/features/roadmap/path";
import { exercisesByStage } from "@/features/roadmap/exercises";
import { RoadmapView } from "@/features/roadmap/roadmap-view";
import { STAGE_INTERVIEW_TOPICS } from "@/features/roadmap/interview-topics";
import { stages } from "@/features/roadmap/stages";
import { flowsForPosts } from "@/features/simulations/layout";
import { roadmapStrings } from "@/features/roadmap/strings";
import { getStrings, isLocale, localePath, type Locale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/roadmap">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.roadmap, description: roadmapStrings(lang).lead } : {};
}

// Lộ trình: dải Học tiếp, bản đồ tám chặng, rồi tám chặng xếp dọc; chặng đang học mở sẵn thành lưới thẻ chủ đề.
// Chỉ gửi xuống trình duyệt những gì trang vẽ: tên, mục tiêu, màu chặng, slug/tên/phút/khoá của từng bài,
// và số câu hỏi / bài tập / mô phỏng sẵn có của mỗi chủ đề (kèm một link).
export default async function RoadmapPage({ params }: PageProps<"/[lang]/roadmap">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const path = await roadmapPath(lang);

  return (
    <PageBody>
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
  const roadmapSlugs = [...new Set(stages.flatMap((stage) => stage.nodes.flatMap((node) => node.posts)))].filter((slug) => bySlug.has(slug));
  const interview = new Map(await Promise.all(roadmapSlugs.map(async (slug) => [slug, await getPostInterviewLinks(locale, slug, 1000)] as const)));
  return stages.map((stage) => ({
    id: stage.id,
    title: stage.title[locale].replace(/^\d+\.\s*/, ""),
    goal: stage.goal[locale],
    level: stage.level,
    levelLabel: levels[stage.level],
    color: coverTheme(stage.id).bg,
    groups: stage.nodes.map((node) => {
      const slugs = node.posts.filter((slug) => bySlug.has(slug));
      const labsHere = (exercises.get(stage.id) ?? []).filter((lab) => slugs.includes(lab.slug));
      const flows = flowsForPosts(slugs, 100);
      return {
        title: node.title[locale],
        posts: slugs.map((slug) => {
          const post = bySlug.get(slug)!;
          return { slug, title: post.title, minutes: post.minutes, ...(post.access && post.access !== "free" ? { locked: true } : {}) };
        }),
        questions: questionLink(slugs.map((slug) => interview.get(slug))),
        exercises: labsHere.length ? { count: labsHere.length, href: localePath(locale, `/project/${labsHere[0].slug}/`) } : undefined,
        simulations: flows.length ? { count: flows.length, href: localePath(locale, `/architecture/${flows[0].id}/`) } : undefined,
      };
    }),
    topics: (STAGE_INTERVIEW_TOPICS[stage.id] ?? []).flatMap((id) => {
      const title = topicTitle.get(id);
      return title ? [{ title, href: questionHref(locale, id) }] : [];
    }),
  }));
}

// Câu hỏi phỏng vấn ghi một trong các bài này làm nguồn (mỗi câu một lần); link tới chủ đề của câu đầu tiên.
function questionLink(links: (PostInterviewLinks | undefined)[]): NodeLink | undefined {
  const questions = new Set(links.flatMap((link) => link?.questions.map((question) => question.href) ?? []));
  const topic = links.find((link) => link?.topics.length)?.topics[0];
  return questions.size && topic ? { count: questions.size, href: topic.href } : undefined;
}
