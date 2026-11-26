import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/page-header";
import { authStrings } from "@/features/auth/strings";
import { VerifiedNotice } from "@/features/auth/verified-notice";
import { todayStrings } from "@/features/home/strings";
import { TodayBoard } from "@/features/home/today";
import { interviewTotal } from "@/features/interview/server/catalog";
import { getAllLabs } from "@/features/labs/server/labs";
import { PostCard } from "@/features/posts/components/post-card";
import { getPosts } from "@/features/posts/server/content";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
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
  const web = getStrings(lang).web;

  return (
    <PageBody className="max-w-[52rem]">
      <Suspense>
        <VerifiedNotice message={authStrings(lang).verified} dismissLabel={authStrings(lang).dismiss} />
      </Suspense>
      <PageHeader title={text.title} lead={text.lead} />
      <TodayBoard locale={lang} postTitles={postTitles} labs={labs.map((lab) => ({ slug: lab.slug, title: lab.title, steps: lab.steps }))} questionTotal={questionTotal} />
      <section className="mt-12" aria-labelledby="latest-posts">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="latest-posts" className="text-[20px] leading-7 font-extrabold tracking-[-0.015em] text-foreground">
            {web.latestTitle}
          </h2>
          <Link href={localePath(lang, "/posts/")} className="group inline-flex items-center gap-1.5 text-ui font-semibold text-primary">
            {web.seeLibrary}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
        <ul className="mt-4 grid gap-5 md:grid-cols-3">
          {posts.slice(0, 3).map((post) => (
            <li key={post.slug}>
              <PostCard post={post} locale={lang} />
            </li>
          ))}
        </ul>
      </section>
    </PageBody>
  );
}
