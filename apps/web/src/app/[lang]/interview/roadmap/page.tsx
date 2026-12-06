import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { InterviewHeader } from "@/features/interview/interview-header";
import { getStudyTopics, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { buildStudySteps, STAGE_INTERVIEW_TOPICS, type StudyStage } from "@/features/interview/study-path";
import { studyPathStrings } from "@/features/interview/study-path-strings";
import { StudyPathView } from "@/features/interview/study-path-view";
import { coverTheme } from "@/features/posts/covers";
import { getPosts } from "@/features/posts/server/content";
import { stages } from "@/features/roadmap/stages";
import { getStrings, isLocale, localePath, type Locale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/roadmap">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: `${interviewStrings(lang).hub.tabs.roadmap}: ${interviewStrings(lang).hub.title}`, description: studyPathStrings(lang).lead } : {};
}

// Phỏng vấn, tab Lộ trình ôn (thay trang /roadmap/ cũ, 06/12/2026): tám chặng, mỗi chặng là các bộ câu của chủ đề phỏng vấn
// thuộc chặng. Chỉ gửi xuống trình duyệt những gì trang vẽ: tên, lời giới thiệu, màu chặng; mỗi bước tên, mô tả, slug câu
// (tô "đã học"), số câu theo cấp, link bộ câu và tối đa 3 bài nền.
export default async function StudyPathPage({ params }: PageProps<"/[lang]/interview/roadmap">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = interviewStrings(lang);
  return (
    <PageBody className="mx-0 max-w-[90rem]">
      <InterviewHeader locale={lang} active="roadmap" lead={studyPathStrings(lang).lead} />
      <StudyPathView locale={lang} stages={await studyPath(lang)} levels={{ junior: strings.levels.junior, mid: strings.levels.mid, senior: strings.levels.senior }} />
    </PageBody>
  );
}

async function studyPath(locale: Locale): Promise<StudyStage[]> {
  const [topics, posts] = await Promise.all([getStudyTopics(locale), getPosts(locale)]);
  const text = studyPathStrings(locale);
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
