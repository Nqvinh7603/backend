import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { getStudyTopics, questionHref } from "@/features/interview/server/catalog";
import { buildStudySteps, STAGE_INTERVIEW_TOPICS, type StudyStage } from "@/features/interview/study-path";
import { coverTheme } from "@/features/posts/covers";
import { getPosts } from "@/features/posts/server/content";
import { RoadmapView } from "@/features/roadmap/roadmap-view";
import { stages } from "@/features/roadmap/stages";
import { roadmapStrings } from "@/features/roadmap/strings";
import { getStrings, isLocale, localePath, type Locale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/roadmap">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = roadmapStrings(lang);
  return { title: text.title, description: text.lead };
}

// Lộ trình: trang riêng của menu (06/12/2026, trước đó là tab Lộ trình ôn của Phỏng vấn). Tám chặng, mỗi chặng là các bộ câu
// của chủ đề phỏng vấn thuộc chặng. Chỉ gửi xuống trình duyệt những gì trang vẽ: tên, lời giới thiệu, màu chặng; mỗi bước
// tên, mô tả, slug câu (tô "đã học"), số câu theo cấp, link bộ câu và tối đa 3 bài nền. Nội dung neo trái như các trang khác.
export default async function RoadmapPage({ params }: PageProps<"/[lang]/roadmap">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = roadmapStrings(lang);
  return (
    <PageBody className="mx-0">
      <PageHeader title={text.title} lead={text.lead} />
      <RoadmapView locale={lang} stages={await studyPath(lang)} />
    </PageBody>
  );
}

async function studyPath(locale: Locale): Promise<StudyStage[]> {
  const [topics, posts] = await Promise.all([getStudyTopics(locale), getPosts(locale)]);
  const text = roadmapStrings(locale);
  const levels = getStrings(locale).levels;
  const postTitle = new Map(posts.map((post) => [post.slug, post.title]));
  const links = {
    setHref: (topic: string, subtopic: string) => `${questionHref(locale, topic)}?set=${subtopic}`,
    post: (slug: string) => {
      const title = postTitle.get(slug);
      return title ? { title, href: localePath(locale, `/posts/${slug}/`) } : undefined;
    },
  };
  return stages.map((stage) => ({
    id: stage.id,
    title: stage.title[locale].replace(/^\d+\.\s*/, ""),
    intro: text.intros[stage.id] ?? stage.goal[locale],
    level: stage.level,
    levelLabel: levels[stage.level],
    color: coverTheme(stage.id).bg,
    steps: buildStudySteps(STAGE_INTERVIEW_TOPICS[stage.id] ?? [], topics, links),
  }));
}
