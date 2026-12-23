import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StageBody, StagePage } from "@/components/page-stage";
import { DeleteAccountSection } from "@/features/account/delete-account-section";
import { EmailSettings } from "@/features/account/email-settings";
import { GithubConnection } from "@/features/account/github-connection";
import { interviewTotal } from "@/features/interview/server/catalog";
import { getAllLabs } from "@/features/labs/server/labs";
import { LevelHistoryCard } from "@/features/level-test/history-card";
import { TodayBoard } from "@/features/home/today";
import { AfterProgress } from "@/features/me/after-progress";
import { ProgressOverview } from "@/features/me/progress-overview";
import { ProgressStage } from "@/features/me/progress-stage";
import { ProAccount } from "@/features/pro/pro-account";
import { ProfileSettings } from "@/features/profile/profile-settings";
import { StartChecklist } from "@/features/me/start-checklist";
import { meStrings } from "@/features/me/strings";
import { getPosts } from "@/features/posts/server/content";
import { stages } from "@/features/roadmap/stages";
import { getStrings, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.progress } : {};
}

// Tiến độ: tổng quan từ kho tiến độ, rồi kết nối GitHub (#connections), cài đặt email, cuối cùng là khối tự xoá tài khoản (#delete-account). Mục lục gửi xuống chỉ gồm slug theo chặng và số bước bài tập.
export default async function ProgressPage({ params }: PageProps<"/[lang]/me">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [posts, labs, questionTotal] = await Promise.all([getPosts(lang), getAllLabs(lang), interviewTotal(lang)]);
  const existing = new Set(posts.map((post) => post.slug));
  const catalog = {
    stages: stages.map((stage) => ({
      id: stage.id,
      title: stage.title[lang].replace(/^\d+\.\s*/, ""),
      posts: [...new Set(stage.nodes.flatMap((node) => node.posts))].filter((slug) => existing.has(slug)),
    })),
    questionTotal,
    labs: labs.map((lab) => ({ slug: lab.slug, steps: lab.steps.length })),
  };

  return (
    <StagePage>
      <ProgressStage locale={lang} title={getStrings(lang).web.menu.progress} />
      <StageBody>
        <TodayBoard locale={lang} postTitles={Object.fromEntries(posts.map((post) => [post.slug, post.title]))} labs={labs.map(({ slug, title, steps }) => ({ slug, title, steps }))} questionTotal={questionTotal} />
        <ProgressOverview locale={lang} catalog={catalog} />
        <StartChecklist locale={lang} />
        <LevelHistoryCard locale={lang} />
        <AfterProgress title={meStrings(lang).progress.settings}>
          <div className="min-w-0">
            <ProAccount locale={lang} />
            <ProfileSettings locale={lang} />
          </div>
          <div className="min-w-0">
            <GithubConnection locale={lang} />
            <EmailSettings locale={lang} />
            <DeleteAccountSection locale={lang} />
          </div>
        </AfterProgress>
      </StageBody>
    </StagePage>
  );
}
