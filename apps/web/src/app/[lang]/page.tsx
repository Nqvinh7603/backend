import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { todayStrings } from "@/features/home/strings";
import { HomeHeroActions } from "@/features/home/home-start";
import { MemberHome } from "@/features/home/member-home";
import { getTodayCatalog } from "@/features/home/server/today-catalog";
import { BreakIt } from "@/features/home/break-it";
import { packSlugs } from "@/features/home/coverage";
import { GradePitch, MoreWays, SectionHead, TopicIndex } from "@/features/home/home-sections";
import { getHeroQuestions } from "@/features/home/server/hero-questions";
import { StudyingNow } from "@/features/presence/studying-now";
import { getGroupSummaries, interviewTotal, questionHref } from "@/features/interview/server/catalog";
import { PostCard } from "@/features/posts/components/post-card";
import { featuredFirst } from "@/features/content/status";
import { getQuickTest } from "@/features/level-test/server/quick";
import { getPosts } from "@/features/posts/server/content";
import { getNotebookFromPrice } from "@/features/pro/server/notebook-price";
import { formatVnd } from "@/features/pro/types";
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

// Trang chủ. Thành viên: thẻ "Việc hôm nay" (features/home/member-home.tsx). Khách (22/12/2026, "bản đồ hệ thống"): hero cho làm hỏng
// một khối và đọc câu phỏng vấn về đúng chỗ đó, mục lục chủ đề, AI chấm câu trả lời, các lối luyện khác, ba bài mới.
// Câu dẫn dài (lead) vẫn là mô tả trang cho máy tìm kiếm; trên trang là một câu ngắn.
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = todayStrings(lang);
  const [posts, questionTotal, groups, notebookFrom, todayCatalog, quickTest, heroQuestions] = await Promise.all([getPosts(lang), interviewTotal(lang), getGroupSummaries(lang), getNotebookFromPrice(lang), getTodayCatalog(lang), getQuickTest(lang), getHeroQuestions(lang)]);
  const web = getStrings(lang).web;
  const lead = text.lead(questionTotal);
  const notebookPrice = notebookFrom === null ? null : formatVnd(notebookFrom);
  const areas = groups.map((group) => ({ id: group.id, title: group.title, href: questionHref(lang, group.id), topics: group.topics.map(({ id, title }) => ({ id, title })), total: group.questionCount, packed: packSlugs(group.slugs) }));

  return (
    <>
    <div className="hide-for-guests">
      <MemberHome locale={lang} catalog={todayCatalog} areas={areas} notebookFrom={notebookPrice} />
    </div>
    <div className="guest-only">
    <PageBody>
      <JsonLd data={websiteJsonLd(lang, { name: getStrings(lang).siteTitle, description: lead })} />
      {/* Thành viên: một việc hôm nay (MemberHome). Khách: phần giới thiệu bên dưới. Cả hai có sẵn trong HTML, CSS ẩn một phần trước
          khi vẽ theo lần /api/me gần nhất (html[data-banner-audience]), nên không có phần nào chen vào sau. */}
      <section className="guest-only">
        <BreakIt locale={lang} questions={heroQuestions}>
          {/* "● N người đang ôn" (ẩn khi dưới 3 người) đứng cạnh dòng số câu, không chiếm thêm hàng trên màn hẹp khi trống. */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p className="text-desc text-muted-foreground tabular-nums">{text.eyebrow(questionTotal)}</p>
            <StudyingNow locale={lang} />
          </div>
          <h1 className="mt-4 max-w-[38rem] text-hero-sm text-balance text-foreground sm:text-display sm:font-semibold min-[85rem]:text-hero">{text.title}</h1>
          <p className="mt-5 max-w-lg text-lead text-pretty text-muted-foreground">{text.heroLead}</p>
          <HomeHeroActions locale={lang} hasQuick={quickTest !== null} />
        </BreakIt>
      </section>
      <div className="guest-only">
      <TopicIndex locale={lang} groups={groups.map((group) => ({ id: group.id, title: group.title, questionCount: group.questionCount, href: questionHref(lang, group.id), topics: group.topics }))} />
      <GradePitch locale={lang} />
      <MoreWays locale={lang} notebookFrom={notebookPrice} />
      <section className="mt-16" aria-labelledby="latest-posts">
        <SectionHead id="latest-posts" title={web.latestTitle} link={{ href: localePath(lang, "/posts/"), label: web.seeLibrary }} />
        <ul className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-3">
          {featuredFirst(posts).slice(0, 3).map((post) => (
            <li key={post.slug} className="min-w-0">
              <PostCard post={post} locale={lang} />
            </li>
          ))}
        </ul>
      </section>
      </div>
    </PageBody>
    </div>
    </>
  );
}
