import { ConsentPrompt } from "@/features/account/consent-prompt";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/page-header";
import { authStrings } from "@/features/auth/strings";
import { VerifiedNotice } from "@/features/auth/verified-notice";
import { todayStrings } from "@/features/home/strings";
import { HomeStart } from "@/features/home/home-start";
import { OnboardingChecklist } from "@/features/activation/onboarding-checklist";
import { DailyChallengeCard } from "@/features/challenge/daily-challenge-card";
import { TodayBoard } from "@/features/home/today";
import { interviewTotal } from "@/features/interview/server/catalog";
import { getAllLabs } from "@/features/labs/server/labs";
import { PostCard } from "@/features/posts/components/post-card";
import { featuredFirst } from "@/features/content/status";
import { getPosts } from "@/features/posts/server/content";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";
import { websiteJsonLd } from "@/lib/structured-data";
import { JsonLd } from "@/components/json-ld";

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const strings = getStrings(lang);
  // Trang chủ: tên site + việc site làm (không theo mẫu "%s · Tên site"), mô tả là câu dẫn của Hôm nay.
  return pageMetadata({ locale: lang, path: "/", title: `${strings.siteTitle} · ${strings.web.hero.eyebrow}`, absoluteTitle: true, description: todayStrings(lang).lead(await interviewTotal(lang)), siteName: strings.siteTitle });
}

// Hôm nay: thông điệp chính của site (tên trang + câu dẫn), rồi với khách nút tạo tài khoản + ba điểm giá trị,
// với thành viên bảng ba việc (đọc tiếp, câu cần ôn, bước bài tập hôm nay); cuối là ba bài mới.
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = todayStrings(lang);
  const [posts, labs, questionTotal] = await Promise.all([getPosts(lang), getAllLabs(lang), interviewTotal(lang)]);
  const postTitles = Object.fromEntries(posts.map((post) => [post.slug, post.title]));
  const web = getStrings(lang).web;
  const lead = text.lead(questionTotal);

  return (
    <PageBody className="max-w-[52rem]">
      <JsonLd data={websiteJsonLd(lang, { name: getStrings(lang).siteTitle, description: lead })} />
      {/* Thành viên mới (7 ngày đầu): thẻ "Bắt đầu" trên cùng, trên cả tiêu đề; người khác thẻ không vẽ gì. */}
      <OnboardingChecklist locale={lang} />
      <Suspense>
        <VerifiedNotice message={authStrings(lang).verified} dismissLabel={authStrings(lang).dismiss} />
      </Suspense>
      <PageHeader title={text.title} lead={lead} />
      <HomeStart locale={lang} questionTotal={questionTotal}>
        <ConsentPrompt locale={lang} />
        <DailyChallengeCard locale={lang} />
        <TodayBoard locale={lang} postTitles={postTitles} labs={labs.map((lab) => ({ slug: lab.slug, title: lab.title, steps: lab.steps }))} questionTotal={questionTotal} />
      </HomeStart>
      <section className="mt-12" aria-labelledby="latest-posts">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="latest-posts" className="text-subhead text-foreground">
            {web.latestTitle}
          </h2>
          <Link href={localePath(lang, "/posts/")} className="group inline-flex min-h-6 items-center gap-1.5 text-ui font-semibold text-primary">
            {web.seeLibrary}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
        <ul className="mt-4 grid gap-5 md:grid-cols-3">
          {featuredFirst(posts).slice(0, 3).map((post, index) => (
            <li key={post.slug}>
              {/* Bìa card đầu thường lọt vào màn hình đầu trên điện thoại (thành LCP): tải sớm, không lazy. */}
              <PostCard post={post} locale={lang} priority={index === 0} />
            </li>
          ))}
        </ul>
      </section>
    </PageBody>
  );
}
