import { ConsentPrompt } from "@/features/account/consent-prompt";
import { OfferCard } from "@/features/pro/offer-card";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { todayStrings } from "@/features/home/strings";
import { HomeHeroActions, HomeStart } from "@/features/home/home-start";
import { LearningWays, SampleKeyCard, SectionHead, TopicTiles } from "@/features/home/home-sections";
import { OnboardingChecklist } from "@/features/activation/onboarding-checklist";
import { pickSessionCards } from "@/features/activation/session-plan";
import { TodayPlan } from "@/features/activation/today-plan";
import { CommunityCard } from "@/features/community/community-card";
import { DailyChallengeCard } from "@/features/challenge/daily-challenge-card";
import { TodayBoard } from "@/features/home/today";
import { StudyingNow } from "@/features/presence/studying-now";
import { getGroupSummaries, getQuestionDeck, interviewTotal, questionHref } from "@/features/interview/server/catalog";
import { getAllLabs } from "@/features/labs/server/labs";
import { LevelTestHeroLink } from "@/features/level-test/hero-link";
import { PostCard } from "@/features/posts/components/post-card";
import { featuredFirst } from "@/features/content/status";
import { getPosts } from "@/features/posts/server/content";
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

// Câu của thẻ chốt mẫu ở hero và nút "Thử một câu".
const SAMPLE_QUESTION = { topic: "collections-dsa", slug: "hashmap-internals" };

// Hôm nay (phương án A "bớt chữ, thêm hình", 06/12/2026): hero hai cột (thông điệp chính + thẻ chốt mẫu thật), với thành viên
// bảng ba việc (đọc tiếp, câu cần ôn, bước bài tập hôm nay), hàng bảy ô chủ đề có logo, "Ba cách học" có ảnh,
// thẻ cộng đồng Discord (08/12/2026), ba bài mới.
// Câu dẫn dài (lead) vẫn là mô tả trang cho máy tìm kiếm; trên trang là một câu ngắn.
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = todayStrings(lang);
  const [posts, labs, questionTotal, groups, deck] = await Promise.all([getPosts(lang), getAllLabs(lang), interviewTotal(lang), getGroupSummaries(lang), getQuestionDeck(lang)]);
  // "Hôm nay của bạn: 3 câu" (thành viên ít tiến độ): vài câu free mỗi level, chỉ tiêu đề; trình duyệt bỏ câu đã học.
  const planDecks = { junior: pickSessionCards(deck, "junior", 12), mid: pickSessionCards(deck, "mid", 12), senior: pickSessionCards(deck, "senior", 12) };
  const postTitles = Object.fromEntries(posts.map((post) => [post.slug, post.title]));
  const web = getStrings(lang).web;
  const lead = text.lead(questionTotal);
  const sampleHref = questionHref(lang, SAMPLE_QUESTION.topic, SAMPLE_QUESTION.slug);

  return (
    <PageBody>
      <JsonLd data={websiteJsonLd(lang, { name: getStrings(lang).siteTitle, description: lead })} />
      {/* Thành viên mới (7 ngày đầu): thẻ "Bắt đầu" trên cùng, trên cả tiêu đề; người khác thẻ không vẽ gì. */}
      <OnboardingChecklist locale={lang} />
      <section className="grid grid-cols-1 items-center gap-8 border border-border bg-card p-5 sm:p-8 xl:grid-cols-[minmax(0,1fr)_400px] xl:p-10">
        <div className="min-w-0">
          {/* "● N người đang ôn" (ẩn khi dưới 3 người) đứng cạnh dòng số liệu của site, không chiếm thêm hàng trên màn hẹp khi trống. */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p className="text-label text-primary tabular-nums">{text.eyebrow(questionTotal, posts.length)}</p>
            <StudyingNow locale={lang} />
          </div>
          <h1 className="mt-3 max-w-[40rem] text-title-sm text-balance text-foreground sm:text-display">{text.title}</h1>
          <p className="mt-4 max-w-xl text-lead text-balance text-muted-foreground">{text.heroLead}</p>
          <HomeHeroActions locale={lang} tryHref={sampleHref} />
          {/* Kiểm tra trình độ (09/12/2026): chỉ hiện khi tính năng mở cho phiên này (chưa ra mắt: chủ site / quản trị). */}
          <LevelTestHeroLink locale={lang} />
        </div>
        <SampleKeyCard locale={lang} href={sampleHref} />
      </section>
      <HomeStart>
        <div className="mt-8">
          <TodayPlan locale={lang} decks={planDecks} />
          <ConsentPrompt locale={lang} />
          <OfferCard locale={lang} />
          <DailyChallengeCard locale={lang} />
          <TodayBoard locale={lang} postTitles={postTitles} labs={labs.map((lab) => ({ slug: lab.slug, title: lab.title, steps: lab.steps }))} questionTotal={questionTotal} />
        </div>
      </HomeStart>
      <TopicTiles locale={lang} groups={groups.map((group) => ({ id: group.id, title: group.title, questionCount: group.questionCount, href: questionHref(lang, group.id) }))} />
      <LearningWays locale={lang} questionTotal={questionTotal} />
      <CommunityCard locale={lang} />
      <section className="mt-10" aria-labelledby="latest-posts">
        <SectionHead id="latest-posts" title={web.latestTitle} link={{ href: localePath(lang, "/posts/"), label: web.seeLibrary }} />
        <ul className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-3">
          {featuredFirst(posts).slice(0, 3).map((post) => (
            <li key={post.slug} className="min-w-0">
              <PostCard post={post} locale={lang} />
            </li>
          ))}
        </ul>
      </section>
    </PageBody>
  );
}
