import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { todayStrings } from "@/features/home/strings";
import { Stage } from "@/features/home/stage/stage";
import { HomeHeroActions } from "@/features/home/home-start";
import { MemberHome } from "@/features/home/member-home";
import { getTodayCatalog } from "@/features/home/server/today-catalog";
import { packSlugs } from "@/features/home/coverage";
import { SectionHead, TopicIndex } from "@/features/home/home-sections";
import { getHeroQuestions } from "@/features/home/server/hero-questions";
import { JdPitch } from "@/features/jd/jd-pitch";
import { StudyingNow } from "@/features/presence/studying-now";
import { getGroupSummaries, interviewTotal, questionHref } from "@/features/interview/server/catalog";
import { PostTile } from "@/features/library/post-tile";
import { libraryPosts } from "@/features/library/server/posts";
import { postCardLabels } from "@/features/posts/components/post-card";
import { getQuickTest } from "@/features/level-test/server/quick";
import { HomeIntro } from "@/features/learn/home-intro";
import { getLesson, getStages } from "@/features/learn/server/content";
import { getNextStages } from "@/features/learn/server/next-stages";
import { learnStrings } from "@/features/learn/strings";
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

// Trang chủ. Thành viên: thẻ "Việc hôm nay" (features/home/member-home.tsx). Khách (27/12/2026): học từ số 0 (khung
// "Chạy từng dòng", mười hai chặng có ba nhãn nên bắt đầu từ đâu), rồi mới tới phần ôn phỏng vấn: bản đồ hệ thống, dán JD, mục lục chủ đề, ba bài mới.
// Câu dẫn dài (lead) vẫn là mô tả trang cho máy tìm kiếm; trên trang là một câu ngắn.
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = todayStrings(lang);
  const [posts, questionTotal, groups, notebookFrom, todayCatalog, quickTest, heroQuestions, learnStages, nextStages, demoLesson] = await Promise.all([libraryPosts(lang), interviewTotal(lang), getGroupSummaries(lang), getNotebookFromPrice(lang), getTodayCatalog(lang), getQuickTest(lang), getHeroQuestions(lang), getStages(lang), getNextStages(lang), getLesson(lang, "vong-lap-for")]);
  const demo = demoLesson?.parts.find((part) => part.kind === "trace") ?? null;
  const web = getStrings(lang).web;
  const lead = text.lead(questionTotal);
  const notebookPrice = notebookFrom === null ? null : formatVnd(notebookFrom);
  const areas = groups.map((group) => ({ id: group.id, title: group.title, href: questionHref(lang, group.id), topics: group.topics.map(({ id, title }) => ({ id, title })), total: group.questionCount, packed: packSlugs(group.slugs) }));

  return (
    <>
    {/* Thành viên và khách: cả hai có sẵn trong HTML, CSS ẩn một phần trước khi vẽ theo lần /api/me gần nhất
        (html[data-banner-audience]), nên không có phần nào chen vào sau. */}
    <div className="hide-for-guests">
      <MemberHome locale={lang} stages={learnStages} catalog={todayCatalog} areas={areas} notebookFrom={notebookPrice} />
    </div>
    <div className="guest-only">
      <PageBody className="max-w-[88rem]">
        <JsonLd data={websiteJsonLd(lang, { name: getStrings(lang).siteTitle, description: lead })} />
        <HomeIntro locale={lang} stages={learnStages} nextStages={nextStages} demo={demo} />
      </PageBody>
      <Stage locale={lang} questions={heroQuestions}>
        <h2 className="text-title-sm font-semibold text-balance text-foreground sm:text-title">{learnStrings(lang).home.interviewTitle}</h2>
        <p className="stage-lead mt-4 max-w-lg text-lead text-pretty text-muted-foreground max-sm:hidden">{text.heroLead}</p>
        {/* Số câu nằm dưới tiêu đề (không còn là nhãn nhỏ phía trên). "● N người đang ôn" (ẩn khi dưới 3 người) đứng cạnh, không chiếm thêm hàng khi trống. */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          <p className="text-desc text-muted-foreground tabular-nums">{text.eyebrow(questionTotal)}</p>
          <StudyingNow locale={lang} />
        </div>
        <HomeHeroActions locale={lang} hasQuick={quickTest !== null} />
      </Stage>
    <PageBody className="max-w-[88rem]">
      <JdPitch locale={lang} />
      <TopicIndex locale={lang} groups={groups.map((group) => ({ id: group.id, title: group.title, questionCount: group.questionCount, href: questionHref(lang, group.id), topics: group.topics }))} />
      <section className="mt-16" aria-labelledby="latest-posts">
        <SectionHead id="latest-posts" title={web.latestTitle} link={{ href: localePath(lang, "/posts/"), label: web.seeLibrary }} />
        <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
          {posts.slice(0, 3).map((post) => (
            <li key={post.slug} className="min-w-0">
              <PostTile post={post} labels={postCardLabels(post, lang)} locale={lang} />
            </li>
          ))}
        </ul>
      </section>
    </PageBody>
    </div>
    </>
  );
}
