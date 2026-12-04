import { SimulationLinks } from "@/features/simulations/simulation-links";
import { ArrowRight, CalendarDays, Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MemberLink } from "@/features/access/member-link";
import { notFound } from "next/navigation";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { ReadingTracker } from "@/features/posts/components/reading-tracker";
import { PostMini, StageBadge } from "@/features/posts/components/post-card";
import { PostCover } from "@/features/posts/components/post-cover";
import { postCoverSrc, postOgImage } from "@/features/posts/cover-src";
import { relatedPosts } from "@/features/posts/related";
import { TableOfContents } from "@/features/posts/components/table-of-contents";
import { CommentCount, CommentSection } from "@/features/comments/comment-section";
import { commentTarget } from "@/features/comments/types";
import { PostContributions } from "@/features/contribute/post-contributions";
import { PostInterviewLinks } from "@/features/interview/post-interview-links";
import { ContentPreviewBanner } from "@/features/content/preview-banner";
import { getPostInterviewLinks } from "@/features/interview/server/catalog";
import { getPost, getPosts, getSlugs } from "@/features/posts/server/content";
import { renderMarkdown } from "@/features/posts/server/markdown";
import { SeriesBar, SeriesPager } from "@/features/posts/components/series-nav";
import { seriesNeighbors, splitSeriesLine } from "@/features/posts/series";
import { nextPostOnRoadmap, stageOfPost } from "@/features/roadmap/stages";
import { SaveButton } from "@/features/me/save-button";
import { ShareButton } from "@/features/share/share-button";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { formatDate } from "@shared/lib/i18n";
import { absoluteUrl, pageMetadata } from "@/lib/seo";
import { articleJsonLd, breadcrumbJsonLd } from "@/lib/structured-data";
import { JsonLd } from "@/components/json-ld";
import { profile } from "@/features/about/profile";

// Slug không có trong danh sách dựng sẵn: chờ bản render xong rồi mới trả, để notFound() thành HTTP 404 thật
// (không gửi khung dự phòng 200 trước).
export const ensureStatic = "navigation";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getSlugs(params.lang)).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/posts/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const post = await getPost(lang, slug);
  if (!post) return {};
  // Thẻ OG/Twitter để link chia sẻ hiện ảnh bìa PNG 1200×630, tiêu đề, mô tả; og:type article kèm ngày và tác giả.
  return pageMetadata({
    locale: lang,
    path: `/posts/${slug}/`,
    title: post.title,
    description: post.description,
    siteName: getStrings(lang).siteTitle,
    image: { url: postOgImage(lang, slug), alt: post.title },
    article: { publishedTime: post.date, modifiedTime: post.updated ?? post.date, authors: [absoluteUrl(localePath(lang, "/about/"))], tags: post.tags },
  });
}

export default async function PostPage({ params }: PageProps<"/[lang]/posts/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const post = await getPost(lang, slug);
  if (!post) notFound();
  const strings = getStrings(lang);
  // Dòng "> Cụm bài …" viết tay thành SeriesBar (đầu bài) + SeriesPager (cuối bài), không render lại trong thân bài.
  const series = post.seriesNav;
  const [{ html, headings }, interviewLinks] = await Promise.all([renderMarkdown(series ? splitSeriesLine(post.body, slug).body : post.body), getPostInterviewLinks(lang, slug)]);
  const stage = stageOfPost(slug);
  const nextSlug = nextPostOnRoadmap(slug)?.slug;
  const posts = await getPosts(lang);
  // "Đọc tiếp trên lộ trình" chỉ hiện khi cụm bài không có bài sau và bài đó không nằm trong cụm (khỏi hai nút "tiếp" trùng nhau).
  const hasSeriesNext = series ? !!seriesNeighbors(series).next : false;
  const inSeries = (candidate: string) => !!series?.entries.some((entry) => entry.slug === candidate);
  const next = nextSlug && !hasSeriesNext && !inSeries(nextSlug) ? posts.find((item) => item.slug === nextSlug) : undefined;
  const related = relatedPosts(post, posts, (item) => stageOfPost(item)?.id, 4).map(({ slug: relatedSlug, title, minutes }) => ({ slug: relatedSlug, title, minutes }));
  const relatedTitle = strings.web.relatedPosts;
  const shareUrl = absoluteUrl(localePath(lang, `/posts/${slug}/`));

  return (
    <article className="px-4 py-8 sm:px-8 lg:py-10">
      <JsonLd
        data={[
          articleJsonLd({ locale: lang, slug, title: post.title, description: post.description, date: post.date, updated: post.updated, tags: post.tags, image: postOgImage(lang, slug), author: profile.name[lang], siteName: strings.siteTitle }),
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
            <ContentPreviewBanner locale={lang} type="post" slug={slug} />
            <PostCover src={postCoverSrc(lang, slug)} className="aspect-[40/21] border border-border" priority />
            {stage && (
              <MemberLink href={localePath(lang, `/roadmap/#${stage.id}`)} className="mt-6 inline-flex underline-offset-4 hover:underline">
                <StageBadge stageId={stage.id} label={stage.title[lang]} className="hover:text-foreground" />
              </MemberLink>
            )}
            <h1 className="mt-3 text-title-sm sm:text-title text-balance text-foreground">{post.title}</h1>
            <p className="mt-3 text-lead text-muted-foreground">{post.description}</p>
            <div className="mt-5 flex items-center gap-4 border-t border-border pt-3">
              <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-meta font-medium text-muted-foreground sm:gap-x-6">
                <span className="flex items-center gap-1.5">
                  <CalendarDays className="size-4" />
                  {formatDate(new Date(post.updated ?? post.date), lang)}
                </span>
                <span className="flex items-center gap-1.5 tabular-nums">
                  <Clock className="size-4" />
                  {strings.web.minutes(post.minutes)}
                </span>
                {post.level && <LevelMeter level={post.level} label={strings.levels[post.level]} className="text-meta font-medium" />}
              </p>
              <div className="-mr-2.5 flex shrink-0 items-center">
                <CommentCount locale={lang} target={commentTarget("post", slug)} />
                <SaveButton locale={lang} kind="post" id={slug} compact />
                <ShareButton locale={lang} url={shareUrl} title={post.title} description={post.description} compact />
              </div>
            </div>
          </header>
          {series && <SeriesBar locale={lang} series={series} className="mt-6" />}
          <div className={series ? "-mt-px xl:hidden" : "mt-6 xl:hidden"}>
            <TableOfContents headings={headings} title={strings.web.onThisPage} variant="inline" />
          </div>
          <SimulationLinks locale={lang} posts={[slug]} className="mt-6" />
          <div className="prose mt-8" data-reading dangerouslySetInnerHTML={{ __html: html }} />
          <PostInterviewLinks locale={lang} links={interviewLinks} />
          {series && <SeriesPager locale={lang} series={series} className="mt-12" />}
          <PostContributions locale={lang} slug={slug} levels={strings.levels} />
          <CommentSection locale={lang} target={commentTarget("post", slug)} />
          {related.length > 0 && (
            <section className="mt-14 xl:hidden" aria-labelledby="related-bottom">
              <h2 id="related-bottom" className="text-item text-foreground">
                {relatedTitle}
              </h2>
              <div className="mt-2 grid gap-x-6 border-t border-border sm:grid-cols-2">
                {related.map((item) => (
                  <PostMini key={item.slug} post={item} locale={lang} />
                ))}
              </div>
            </section>
          )}
          {next && (
            <Link href={localePath(lang, `/posts/${next.slug}/`)} className="group mt-14 flex items-center justify-between gap-6 border-y border-border py-6 transition-colors hover:bg-item-hover sm:px-4">
              <span className="min-w-0">
                <span className="block text-label text-muted-foreground">{strings.web.readNext}</span>
                <span className="mt-1 block text-item text-foreground group-hover:text-primary">{next.title}</span>
              </span>
              <ArrowRight className="size-5 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
        </div>
        <aside className="hidden xl:block">
          <div className="scrollbar-clean sticky top-20 flex max-h-[calc(100dvh-6rem)] flex-col gap-10 overflow-y-auto pb-6">
            <TableOfContents headings={headings} title={strings.web.onThisPage} />
            {related.length > 0 && (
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
      <ReadingTracker slug={slug} />
    </article>
  );
}
