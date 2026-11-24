import { ArrowRight, CalendarDays, Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { MermaidDiagrams } from "@/features/posts/components/mermaid-diagrams";
import { TechCover } from "@/features/posts/components/tech-cover";
import { postCoverLogos } from "@/features/posts/tech-logos";
import { TableOfContents } from "@/features/posts/components/table-of-contents";
import { PostContributions } from "@/features/contribute/post-contributions";
import { getPost, getPosts, getSlugs } from "@/features/posts/server/content";
import { renderMarkdown } from "@/features/posts/server/markdown";
import { nextPostOnRoadmap, stageOfPost, stageTone } from "@/features/roadmap/stages";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { formatDate } from "@shared/lib/i18n";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getSlugs(params.lang)).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/posts/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const post = await getPost(lang, slug);
  return post ? { title: post.title, description: post.description } : {};
}

export default async function PostPage({ params }: PageProps<"/[lang]/posts/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const post = await getPost(lang, slug);
  if (!post) notFound();
  const strings = getStrings(lang);
  const { html, headings } = await renderMarkdown(post.body);
  const stage = stageOfPost(slug);
  const tone = stage ? stageTone[stage.id] : { tone: 7, badge: "Backend" };
  const logos = postCoverLogos(slug, post.tags, stage?.id);
  const nextSlug = nextPostOnRoadmap(slug)?.slug;
  const next = nextSlug ? (await getPosts(lang)).find((item) => item.slug === nextSlug) : undefined;

  return (
    <article className="px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
      <div className="grid max-w-[1200px] gap-10 xl:grid-cols-[minmax(0,48rem)_14rem]">
        <div className="min-w-0">
          <header className="overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-black/3 dark:ring-white/10">
            <div className="relative">
              <TechCover logos={logos} label={logos[0].title} tone={tone.tone} stageId={stage?.id} layout="row" className="h-40 sm:h-48" />
            </div>
            <div className="p-5 sm:p-6">
              {stage && (
                <Link href={localePath(lang, `/roadmap/#${stage.id}`)} className="text-sm font-medium text-primary hover:underline">
                  {stage.title[lang]}
                </Link>
              )}
              <h1 className="mt-1.5 text-[28px] leading-9 font-extrabold tracking-tight text-balance text-foreground sm:text-[34px] sm:leading-[42px]">{post.title}</h1>
              <p className="mt-2 text-muted-foreground">{post.description}</p>
              <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <CalendarDays className="size-4" />
                  {formatDate(new Date(post.updated ?? post.date), lang)}
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock className="size-4" />
                  {strings.web.minutes(post.minutes)}
                </span>
                {post.level && <LevelMeter level={post.level} label={strings.levels[post.level]} className="text-sm" />}
              </p>
            </div>
          </header>
          <div className="prose mt-8" dangerouslySetInnerHTML={{ __html: html }} />
          <PostContributions locale={lang} slug={slug} levels={strings.levels} />
          {next && (
            <Link href={localePath(lang, `/posts/${next.slug}/`)} className="group mt-12 flex items-center justify-between gap-4 rounded-2xl bg-card p-5 shadow-card ring-1 ring-black/3 transition-shadow hover:shadow-card-hover dark:ring-white/10">
              <span>
                <span className="block text-xs font-medium tracking-wide text-muted-foreground uppercase">{strings.web.readNext}</span>
                <span className="mt-1 block font-semibold text-foreground group-hover:text-primary">{next.title}</span>
              </span>
              <ArrowRight className="size-5 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
        </div>
        <aside className="hidden xl:block">
          <div className="sticky top-24">
            <TableOfContents headings={headings} title={strings.web.onThisPage} />
          </div>
        </aside>
      </div>
      <MermaidDiagrams />
    </article>
  );
}
