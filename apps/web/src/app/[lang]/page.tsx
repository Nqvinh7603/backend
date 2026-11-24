import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/page-header";
import { authStrings } from "@/features/auth/strings";
import { VerifiedNotice } from "@/features/auth/verified-notice";
import { todayStrings } from "@/features/home/strings";
import { TodayBoard } from "@/features/home/today";
import { interviewTotal } from "@/features/interview/server/catalog";
import { getAllLabs } from "@/features/labs/server/labs";
import { getPosts } from "@/features/posts/server/content";
import type { Metadata } from "next";
import { isLocale } from "@/lib/i18n";
import { pageAlternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { alternates: pageAlternates(lang, "/") } : {};
}

// Hôm nay: một bảng ba việc (đọc tiếp, câu cần ôn, bước bài tập hôm nay), không có gì khác.
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = todayStrings(lang);
  const [posts, labs, questionTotal] = await Promise.all([getPosts(lang), getAllLabs(lang), interviewTotal(lang)]);
  const postTitles = Object.fromEntries(posts.map((post) => [post.slug, post.title]));

  return (
    <PageBody className="max-w-[52rem]">
      <Suspense>
        <VerifiedNotice message={authStrings(lang).verified} dismissLabel={authStrings(lang).dismiss} />
      </Suspense>
      <PageHeader title={text.title} lead={text.lead} />
      <TodayBoard locale={lang} postTitles={postTitles} labs={labs.map((lab) => ({ slug: lab.slug, title: lab.title, steps: lab.steps }))} questionTotal={questionTotal} />
    </PageBody>
  );
}
