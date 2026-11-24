import { ArrowRight, CalendarDays, Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MemberLink } from "@/features/access/member-link";
import { notFound } from "next/navigation";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { MermaidDiagrams } from "@/features/posts/components/mermaid-diagrams";
import { TechCover } from "@/features/posts/components/tech-cover";
import { postCoverFamily } from "@/features/posts/tech-logos";
import { TableOfContents } from "@/features/posts/components/table-of-contents";
import { PostContributions } from "@/features/contribute/post-contributions";
import { getPost, getPosts, getSlugs } from "@/features/posts/server/content";
import { renderMarkdown } from "@/features/posts/server/markdown";
import { nextPostOnRoadmap, stageOfPost } from "@/features/roadmap/stages";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { formatDate } from "@shared/lib/i18n";
import { pageAlternates } from "@/lib/seo";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getSlugs(params.lang)).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/posts/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const post = await getPost(lang, slug);
  return post ? { title: post.title, description: post.description, alternates: pageAlternates(lang, `/posts/${slug}/`) } : {};
}

export default async function PostPage({ params }: PageProps<"/[lang]/posts/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const post = await getPost(lang, slug);
  if (!post) notFound();
  const strings = getStrings(lang);
  const { html, headings } = await renderMarkdown(post.body);
  const stage = stageOfPost(slug);
  const nextSlug = nextPostOnRoadmap(slug)?.slug;
  const next = nextSlug ? (await getPosts(lang)).find((item) => item.slug === nextSlug) : undefined;

  return (
    <article className="px-4 py-8 sm:px-8 lg:py-10">
      <div className="mx-auto grid max-w-[1140px] gap-12 xl:grid-cols-[minmax(0,45rem)_15rem] 2xl:gap-16">
        <div className="min-w-0">
          <header>
            <TechCover family={postCoverFamily(slug, post.tags, stage?.id)} className="aspect-[12/5] border border-border" priority />
            {stage && (
              <MemberLink href={localePath(lang, `/roadmap/#${stage.id}`)} className="mt-5 inline-flex h-9 items-center text-[14px] font-medium text-primary underline-offset-4 hover:underline">
                {stage.title[lang]}
              </MemberLink>
            )}
            <h1 className="mt-2 text-[30px] leading-[38px] font-bold tracking-[-0.025em] text-balance text-foreground sm:text-[38px] sm:leading-[46px]">{post.title}</h1>
            <p className="mt-3 text-[17px] leading-7 text-muted-foreground">{post.description}</p>
            <p className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-border pt-4 text-[14px] text-muted-foreground">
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
          </header>
          <div className="mt-6 xl:hidden">
            <TableOfContents headings={headings} title={strings.web.onThisPage} variant="inline" />
          </div>
          <div className="prose mt-8" data-reading dangerouslySetInnerHTML={{ __html: html }} />
          <PostContributions locale={lang} slug={slug} levels={strings.levels} />
          {next && (
            <Link href={localePath(lang, `/posts/${next.slug}/`)} className="group mt-14 flex items-center justify-between gap-6 border-y border-border py-6 transition-colors hover:bg-item-hover sm:px-4">
              <span className="min-w-0">
                <span className="block text-[14px] text-muted-foreground">{strings.web.readNext}</span>
                <span className="mt-1 block text-[18px] leading-7 font-semibold text-foreground group-hover:text-primary">{next.title}</span>
              </span>
              <ArrowRight className="size-5 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
        </div>
        <aside className="hidden xl:block">
          <div className="sticky top-20">
            <TableOfContents headings={headings} title={strings.web.onThisPage} />
          </div>
        </aside>
      </div>
      <MermaidDiagrams />
    </article>
  );
}
