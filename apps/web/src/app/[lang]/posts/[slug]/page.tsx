import { ArrowRight, CalendarDays, Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MemberLink } from "@/features/access/member-link";
import { notFound } from "next/navigation";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { MermaidDiagrams } from "@/features/posts/components/mermaid-diagrams";
import { ReadingTracker } from "@/features/posts/components/reading-tracker";
import { PostMini, StageBadge } from "@/features/posts/components/post-card";
import { PostCover } from "@/features/posts/components/post-cover";
import { postCoverSrc, postOgImage } from "@/features/posts/cover-src";
import { relatedPosts } from "@/features/posts/related";
import { TableOfContents } from "@/features/posts/components/table-of-contents";
import { PostContributions } from "@/features/contribute/post-contributions";
import { PostInterviewLinks } from "@/features/interview/post-interview-links";
import { getPostInterviewLinks } from "@/features/interview/server/catalog";
import { getPost, getPosts, getSlugs } from "@/features/posts/server/content";
import { renderMarkdown } from "@/features/posts/server/markdown";
import { nextPostOnRoadmap, stageOfPost } from "@/features/roadmap/stages";
import { SaveButton } from "@/features/me/save-button";
import { ShareButton } from "@/features/share/share-button";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { formatDate } from "@shared/lib/i18n";
import { absoluteUrl, pageAlternates } from "@/lib/seo";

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
  // Thẻ OG/Twitter để link chia sẻ hiện ảnh bìa (URL tuyệt đối), tiêu đề, mô tả.
  const url = absoluteUrl(localePath(lang, `/posts/${slug}/`));
  const image = { url: absoluteUrl(postOgImage(lang, slug)), width: 1200, height: 630, alt: post.title, type: "image/png" };
  return {
    title: post.title,
    description: post.description,
    alternates: pageAlternates(lang, `/posts/${slug}/`),
    openGraph: { type: "article", url, title: post.title, description: post.description, images: [image], publishedTime: post.date, modifiedTime: post.updated ?? post.date, locale: lang === "vi" ? "vi_VN" : "en_US" },
    twitter: { card: "summary_large_image", title: post.title, description: post.description, images: [image.url] },
  };
}

export default async function PostPage({ params }: PageProps<"/[lang]/posts/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const post = await getPost(lang, slug);
  if (!post) notFound();
  const strings = getStrings(lang);
  const [{ html, headings }, interviewLinks] = await Promise.all([renderMarkdown(post.body), getPostInterviewLinks(lang, slug)]);
  const stage = stageOfPost(slug);
  const nextSlug = nextPostOnRoadmap(slug)?.slug;
  const posts = await getPosts(lang);
  const next = nextSlug ? posts.find((item) => item.slug === nextSlug) : undefined;
  const related = relatedPosts(post, posts, (item) => stageOfPost(item)?.id, 4).map(({ slug: relatedSlug, title, minutes }) => ({ slug: relatedSlug, title, minutes }));
  const relatedTitle = strings.web.relatedPosts;
  const shareUrl = absoluteUrl(localePath(lang, `/posts/${slug}/`));

  return (
    <article className="px-4 py-8 sm:px-8 lg:py-10">
      <div className="mx-auto grid max-w-[1140px] gap-12 xl:grid-cols-[minmax(0,1fr)_17rem] 2xl:gap-16">
        <div className="mx-auto w-full min-w-0 max-w-[70ch] xl:mx-0">
          <header>
            <PostCover src={postCoverSrc(lang, slug)} className="aspect-[40/21] border border-border" priority />
            {stage && (
              <MemberLink href={localePath(lang, `/roadmap/#${stage.id}`)} className="mt-6 inline-flex underline-offset-4 hover:underline">
                <StageBadge stageId={stage.id} label={stage.title[lang]} className="hover:text-foreground" />
              </MemberLink>
            )}
            <h1 className="mt-3 text-[28px] leading-9 font-bold tracking-[-0.02em] text-balance text-foreground">{post.title}</h1>
            <p className="mt-3 text-[16px] leading-[26px] text-muted-foreground">{post.description}</p>
            <div className="mt-5 flex items-center gap-4 border-t border-border pt-3">
              <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-muted-foreground sm:gap-x-6">
                <span className="flex items-center gap-1.5">
                  <CalendarDays className="size-4" />
                  {formatDate(new Date(post.updated ?? post.date), lang)}
                </span>
                <span className="flex items-center gap-1.5 tabular-nums">
                  <Clock className="size-4" />
                  {strings.web.minutes(post.minutes)}
                </span>
                {post.level && <LevelMeter level={post.level} label={strings.levels[post.level]} className="text-[14px]" />}
              </p>
              <div className="-mr-2.5 flex shrink-0 items-center">
                <SaveButton locale={lang} kind="post" id={slug} compact />
                <ShareButton locale={lang} url={shareUrl} title={post.title} description={post.description} compact />
              </div>
            </div>
          </header>
          <div className="mt-6 xl:hidden">
            <TableOfContents headings={headings} title={strings.web.onThisPage} variant="inline" />
          </div>
          <div className="prose mt-8" data-reading dangerouslySetInnerHTML={{ __html: html }} />
          <PostInterviewLinks locale={lang} links={interviewLinks} />
          <PostContributions locale={lang} slug={slug} levels={strings.levels} />
          {related.length > 0 && (
            <section className="mt-14 xl:hidden" aria-labelledby="related-bottom">
              <h2 id="related-bottom" className="text-[17px] font-semibold text-foreground">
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
                <span className="block text-[14px] text-muted-foreground">{strings.web.readNext}</span>
                <span className="mt-1 block text-[17px] leading-7 font-semibold text-foreground group-hover:text-primary">{next.title}</span>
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
                <h2 id="related-aside" className="text-[14px] font-semibold text-foreground">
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
      <MermaidDiagrams />
      <ReadingTracker slug={slug} />
    </article>
  );
}
