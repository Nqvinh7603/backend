import { SimulationLinks } from "@/features/simulations/simulation-links";
import { CalendarDays, Clock } from "lucide-react";
import Link from "next/link";
import { MemberLink } from "@/features/access/member-link";
import { notFound } from "next/navigation";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { ReadingTracker } from "@/features/posts/components/reading-tracker";
import { ReadBeacon } from "@/features/posts/components/read-beacon";
import { ReadCount } from "@/features/posts/components/read-count";
import { postCardData, PostMini } from "@/features/posts/components/post-card";
import { PostHead } from "@/features/posts/components/post-head";
import { postOgImage } from "@/features/posts/cover-src";
import { postLook } from "@/features/posts/post-look";
import { cutTeaser, stripPaywallMarker } from "@/features/posts/paywall";
import { PostSignupCard } from "@/features/posts/components/signup-card";
import { PostPaywall } from "@/features/posts/components/post-paywall";
import { RememberLocked } from "@/features/pro/unlock-note";
import { TrialNote } from "@/features/pro/trial-note";
import { relatedPosts } from "@/features/posts/related";
import { TableOfContents } from "@/features/posts/components/table-of-contents";
import { CommentCount, CommentSection } from "@/features/comments/comment-section";
import { commentTarget } from "@/features/comments/types";
import { ContributorCredit } from "@/features/contribute/contributor-credit";
import { PostContributions } from "@/features/contribute/post-contributions";
import { PostInterviewLinks } from "@/features/interview/post-interview-links";
import { ContentPreviewBanner } from "@/features/content/preview-banner";
import { getPostInterviewLinks } from "@/features/interview/server/catalog";
import { getQuickTest } from "@/features/level-test/server/quick";
import { getPost, getPostAccess, getPosts } from "@/features/posts/server/content";
import { renderMarkdown } from "@/features/posts/server/markdown";
import { SeriesBar, SeriesPager } from "@/features/posts/components/series-nav";
import { seriesNeighbors, splitSeriesLine } from "@/features/posts/series";
import { BasicsLine } from "@/features/learn/basics-line";
import { basicsOfPost } from "@/features/learn/server/content";
import { stepPlaceOf } from "@/features/learn/server/next-stages";
import { StageAside, StageBar } from "@/features/learn/stage-bar";
import { StepNext } from "@/features/learn/step-place";
import { nextPostOnRoadmap, stageOfPost } from "@/features/roadmap/stages";
import { SaveButton } from "@/features/me/save-button";
import { ShareButton } from "@/features/share/share-button";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { formatDate } from "@shared/lib/i18n";
import { absoluteUrl } from "@/lib/seo";
import { articleJsonLd, breadcrumbJsonLd, PAYWALL_CLASS } from "@/lib/structured-data";
import { JsonLd } from "@/components/json-ld";

// Trang một bài, hai bản (05/12/2026, bài Pro):
//   full    toàn bài (bài free cho mọi người; bài pro / pro_only chỉ khi proxy.ts đã cho phép: Pro, quản trị, hay một lượt đọc thử)
//   teaser  phần đầu bài (features/posts/paywall.ts) + mục lục khoá của phần còn lại + bảng mời Pro. Phần sau chỗ cắt không
//           được render, nên HTML / RSC của bản này không có chữ nào của nó. proxy.ts viết lại ngầm URL bài sang ./teaser/
//           cho khách và thành viên chưa được đọc; máy tìm kiếm nhận đúng bản khách nhận.
export async function PostView({ lang, slug, mode }: { lang: Locale; slug: string; mode: "full" | "teaser" }) {
  const post = await getPost(lang, slug);
  if (!post) notFound();
  // Bản teaser chỉ tới được qua proxy.ts (đã thấy bài cần Pro, /teaser/ gõ thẳng bị đưa về URL bài). Bản đồ trạng thái của
  // trang dựng sẵn có thể chậm hơn proxy vài giây ngay sau khi quản trị đổi access: vẫn cắt như bài pro, không bao giờ trả cả bài.
  const resolved = await getPostAccess(lang, slug);
  const access = mode === "teaser" && resolved === "free" ? "pro" : resolved;
  const isPaywalled = access !== "free";
  const strings = getStrings(lang);
  // Dòng "> Cụm bài …" viết tay thành SeriesBar (đầu bài) + SeriesPager (cuối bài), không render lại trong thân bài.
  const series = post.seriesNav;
  const source = series ? splitSeriesLine(post.body, slug).body : post.body;
  const cut = access === "free" ? null : cutTeaser(source, access);
  const [main, gated, interviewLinks, quickTest, basics, place] = await Promise.all([
    renderMarkdown(cut ? cut.teaser : stripPaywallMarker(source)),
    cut && mode === "full" ? renderMarkdown(cut.rest) : null,
    getPostInterviewLinks(lang, slug),
    isPaywalled ? null : getQuickTest(lang),
    basicsOfPost(lang, slug, post.area),
    stepPlaceOf(lang, { post: slug }),
  ]);
  const html = main.html;
  const headings = gated ? [...main.headings, ...gated.headings] : main.headings;
  const restMinutes = cut ? Math.max(1, Math.round(((cut.words - cut.teaserWords) / cut.words) * post.minutes)) : 0;
  const stage = stageOfPost(slug);
  const { topic } = postCardData(post, lang);
  const nextSlug = nextPostOnRoadmap(slug)?.slug;
  const posts = await getPosts(lang);
  // "Đọc tiếp trên lộ trình" chỉ hiện khi cụm bài không có bài sau và bài đó không nằm trong cụm (khỏi hai nút "tiếp" trùng nhau).
  const hasSeriesNext = series ? !!seriesNeighbors(series).next : false;
  const inSeries = (candidate: string) => !!series?.entries.some((entry) => entry.slug === candidate);
  // Bài thuộc chặng 7 tới 12 thì đầu bài, cột phải và cuối bài đều theo chặng: không kèm thanh "Cụm bài" có số thứ tự khác.
  const next = !place && nextSlug && !hasSeriesNext && !inSeries(nextSlug) ? posts.find((item) => item.slug === nextSlug) : undefined;
  const related = relatedPosts(post, posts, (item) => stageOfPost(item)?.id, 4);
  const relatedTitle = strings.web.relatedPosts;
  const shareUrl = absoluteUrl(localePath(lang, `/posts/${slug}/`));

  return (
    <article className="px-4 py-8 sm:px-8 lg:py-10">
      <JsonLd
        data={[
          articleJsonLd({ locale: lang, slug, title: post.title, description: post.description, date: post.date, updated: post.updated, tags: post.tags, image: postOgImage(lang, slug), author: strings.siteTitle, siteName: strings.siteTitle, paywalled: isPaywalled }),
          breadcrumbJsonLd(lang, [
            { name: strings.siteTitle, path: "/" },
            { name: strings.web.menu.posts, path: "/posts/" },
            { name: post.title, path: `/posts/${slug}/` },
          ]),
        ]}
      />
      <div className="mx-auto grid max-w-[1140px] gap-12 xl:grid-cols-[minmax(0,1fr)_17rem] 2xl:gap-16">
        <div className="mx-auto w-full min-w-0 max-w-[70ch] xl:mx-0">
          <header>
            {place && <StageBar locale={lang} place={place} className="mb-5 px-1" />}
            <ContentPreviewBanner locale={lang} type="post" slug={slug} />
            <PostHead look={postLook(post, stage?.id)} title={post.title} description={post.description} />
            <div className="mt-3 flex items-center gap-4 px-1">
              <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-meta font-medium text-muted-foreground sm:gap-x-6">
                {topic &&
                  (stage ? (
                    <MemberLink href={localePath(lang, `/roadmap/interview/#${stage.id}`)} className="text-foreground underline-offset-4 hover:underline max-sm:basis-full">
                      {topic}
                    </MemberLink>
                  ) : (
                    <Link href={localePath(lang, `/posts/?area=${post.area}`)} className="text-foreground underline-offset-4 hover:underline max-sm:basis-full">
                      {topic}
                    </Link>
                  ))}
                <span className="flex items-center gap-1.5">
                  <CalendarDays className="size-4 max-sm:hidden" />
                  {formatDate(new Date(post.updated ?? post.date), lang)}
                </span>
                <span className="flex items-center gap-1.5 tabular-nums">
                  <Clock className="size-4 max-sm:hidden" />
                  {strings.web.minutes(post.minutes)}
                </span>
                <ReadCount slug={slug} locale={lang} iconClassName="size-4" />
                {post.level && <LevelMeter level={post.level} label={strings.levels[post.level]} className="text-meta font-medium" />}
              </p>
              <div className="-mr-2.5 flex shrink-0 items-center">
                <CommentCount locale={lang} target={commentTarget("post", slug)} />
                <SaveButton locale={lang} kind="post" id={slug} compact />
                <ShareButton locale={lang} url={shareUrl} title={post.title} description={post.description} compact />
              </div>
            </div>
          </header>
          <BasicsLine locale={lang} basics={basics} className="mt-5 px-1" />
          {series && !place && <SeriesBar locale={lang} series={series} className="mt-6" />}
          <div className={series && !place ? "mt-2 xl:hidden" : "mt-6 xl:hidden"}>
            <TableOfContents headings={headings} title={strings.web.onThisPage} variant="inline" />
          </div>
          <SimulationLinks locale={lang} posts={[slug]} className="mt-6" />
          {isPaywalled && mode === "full" && <TrialNote locale={lang} kind="posts" className="mt-6" />}
          <div className="prose mt-8" data-reading dangerouslySetInnerHTML={{ __html: html }} />
          {gated && <div className={`prose ${PAYWALL_CLASS}`} data-reading dangerouslySetInnerHTML={{ __html: gated.html }} />}
          {/* Mốc cuối phần bị khoá: scripts/check-gate.mjs lấy chữ mẫu giữa pro-gated và mốc này. */}
          {gated && <span data-gated-end="" hidden />}
          {cut && mode === "teaser" && <RememberLocked title={post.title} />}
          {cut && mode === "teaser" && (
            <PostPaywall locale={lang} access={access === "pro_only" ? "pro_only" : "pro"} minutes={restMinutes} outline={cut.outline} trialHref={localePath(lang, `/posts/${slug}/`)} className={PAYWALL_CLASS} />
          )}
          <ContributorCredit locale={lang} name={post.contributor} className="mt-8" />
          <PostInterviewLinks locale={lang} links={interviewLinks} />
          {!isPaywalled && <PostSignupCard locale={lang} topic={interviewLinks.topics[0]?.title} questions={interviewLinks.questions.length} hasQuick={quickTest !== null} className="mt-6" />}
          {place && <StepNext locale={lang} place={place} className="mt-12" />}
          {series && !place && <SeriesPager locale={lang} series={series} className="mt-12" />}
          <PostContributions locale={lang} slug={slug} levels={strings.levels} />
          <CommentSection locale={lang} target={commentTarget("post", slug)} />
          {related.length > 0 && (
            <section className={place ? "mt-14" : "mt-14 xl:hidden"} aria-labelledby="related-bottom">
              <h2 id="related-bottom" className="text-item text-foreground">
                {relatedTitle}
              </h2>
              <div className="mt-2 grid gap-x-6 sm:grid-cols-2">
                {related.map((item) => (
                  <PostMini key={item.slug} post={item} locale={lang} />
                ))}
              </div>
            </section>
          )}
          {next && (
            <Link href={localePath(lang, `/posts/${next.slug}/`)} className="lift group mt-14 block rounded-2xl border border-border bg-card p-5">
              <span className="block text-label text-muted-foreground">{strings.web.readNext}</span>
              <span className="mt-1 block text-item text-foreground group-hover:text-primary">{next.title}</span>
            </Link>
          )}
        </div>
        <aside className="hidden xl:block">
          <div data-aside-scroll className="scrollbar-clean sticky top-20 flex max-h-[calc(100dvh-6rem)] flex-col gap-10 overflow-y-auto pb-6">
            <TableOfContents headings={headings} title={strings.web.onThisPage} />
            {place && <StageAside locale={lang} place={place} />}
            {!place && related.length > 0 && (
              <section aria-labelledby="related-aside">
                <h2 id="related-aside" className="text-label text-muted-foreground">
                  {relatedTitle}
                </h2>
                <div className="mt-1 divide-y divide-border">
                  {related.map((item) => (
                    <PostMini key={item.slug} post={item} locale={lang} />
                  ))}
                </div>
              </section>
            )}
          </div>
        </aside>
      </div>
      {mode === "full" && <ReadingTracker slug={slug} />}
      <ReadBeacon slug={slug} />
    </article>
  );
}
