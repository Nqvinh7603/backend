import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChapterToc } from "@/features/book/components/chapter-toc";
import { SaveReadingPosition } from "@/features/book/components/reading-position";
import { SummarySheet } from "@/features/book/components/summary-sheet";
import { shortTitle } from "@/features/book/format";
import { getBookChapters, getChapterSheets } from "@/features/book/server/book";
import { bookStrings } from "@/features/book/strings";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { MermaidDiagrams } from "@/features/posts/components/mermaid-diagrams";
import { getStrings, isLocale, localePath } from "@/lib/i18n";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getBookChapters(params.lang)).map((chapter) => ({ chapter: chapter.id }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/book/[chapter]">): Promise<Metadata> {
  const { lang, chapter: id } = await params;
  if (!isLocale(lang)) return {};
  const chapter = (await getBookChapters(lang)).find((item) => item.id === id);
  return chapter ? { title: `${bookStrings(lang).chapter(chapter.number)}: ${chapter.title}`, description: chapter.goal } : {};
}

export default async function BookChapterPage({ params }: PageProps<"/[lang]/book/[chapter]">) {
  const { lang, chapter: id } = await params;
  if (!isLocale(lang)) notFound();
  const chapters = await getBookChapters(lang);
  const index = chapters.findIndex((item) => item.id === id);
  if (index === -1) notFound();
  const chapter = chapters[index];
  const prev = chapters[index - 1];
  const next = chapters[index + 1];
  const sheets = await getChapterSheets(lang, chapter.id);
  const strings = getStrings(lang);
  const text = bookStrings(lang);
  const tocHref = localePath(lang, "/book/");
  const chapterHref = Object.fromEntries(chapters.map((item) => [item.id, localePath(lang, `/book/${item.id}/`)]));

  return (
    <div className="px-4 py-8 sm:px-8 lg:py-10">
      <div className="mx-auto grid max-w-[1180px] gap-10 lg:grid-cols-[15rem_minmax(0,1fr)] xl:gap-14">
        <aside className="hidden lg:block">
          <ChapterToc chapters={chapters} currentId={chapter.id} title={text.toc} tocHref={tocHref} chapterHref={chapterHref} />
        </aside>

        <article className="min-w-0 max-w-[50rem]">
          <Link href={tocHref} className="inline-flex h-9 items-center gap-1.5 text-[14px] font-medium text-primary underline-offset-4 hover:underline">
            <ArrowLeft className="size-4" />
            {strings.web.menu.book}
          </Link>
          <p className="mt-5 text-[14px] text-muted-foreground tabular-nums">{text.chapterOf(chapter.number, chapters.length)}</p>
          <h1 className="mt-1 text-[28px] leading-9 font-bold tracking-[-0.02em] text-balance text-foreground sm:text-[34px] sm:leading-[42px]">{chapter.title}</h1>
          <p className="mt-2 text-[17px] leading-7 text-muted-foreground">{chapter.goal}</p>
          <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[14px] text-muted-foreground">
            <LevelMeter level={chapter.level} label={strings.levels[chapter.level]} className="text-[14px]" />
            <span className="tabular-nums">{text.posts(chapter.postCount)}</span>
          </p>

          {/* Màn hẹp không có cột mục lục: một danh sách gập sẵn để nhảy tới bài. */}
          <details className="group mt-6 border-y border-border lg:hidden">
            <summary className="flex h-12 cursor-pointer list-none items-center justify-between text-[15px] font-semibold text-foreground [&::-webkit-details-marker]:hidden">
              {text.inChapter}
              <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <ol className="grid gap-3 pb-4 text-[15px]">
              {chapter.nodes.map((node) => (
                <li key={node.id}>
                  <a href={`#${node.id}`} className="font-medium text-foreground hover:text-primary">
                    {node.title}
                  </a>
                  <ul className="mt-1 grid gap-1 pl-3">
                    {node.posts.map((post) => (
                      <li key={post.slug}>
                        <a href={`#post-${post.slug}`} className="block py-0.5 text-muted-foreground hover:text-foreground">
                          {shortTitle(post.title)}
                        </a>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </details>

          {chapter.nodes.map((node) => (
            <section key={node.id} id={node.id} className="mt-14 scroll-mt-20">
              <h2 className="text-[14px] font-semibold text-muted-foreground">{node.title}</h2>
              <div className="mt-2 grid">
                {node.posts.map((post) => sheets[post.slug] && <SummarySheet key={post.slug} locale={lang} post={post} sheet={sheets[post.slug]} />)}
              </div>
            </section>
          ))}

          <nav className="mt-16 grid border-y border-border sm:grid-cols-2 sm:divide-x sm:divide-border" aria-label={text.toc}>
            <ChapterLink href={prev ? chapterHref[prev.id] : tocHref} label={prev ? text.prev : text.backToToc} title={prev ? `${prev.number}. ${prev.title}` : text.toc} direction="prev" />
            <ChapterLink href={next ? chapterHref[next.id] : tocHref} label={next ? text.next : text.backToToc} title={next ? `${next.number}. ${next.title}` : text.toc} direction="next" />
          </nav>
        </article>
      </div>
      <MermaidDiagrams />
      <SaveReadingPosition chapter={chapter.id} />
    </div>
  );
}

function ChapterLink({ href, label, title, direction }: { href: string; label: string; title: string; direction: "prev" | "next" }) {
  const isNext = direction === "next";
  return (
    <Link href={href} className={`group block py-5 transition-colors hover:bg-item-hover sm:px-4 ${isNext ? "border-t border-border sm:border-t-0 sm:text-right" : ""}`}>
      <span className={`flex items-center gap-1.5 text-[14px] text-muted-foreground ${isNext ? "sm:justify-end" : ""}`}>
        {!isNext && <ArrowLeft className="size-4" />}
        {label}
        {isNext && <ArrowRight className="size-4" />}
      </span>
      <span className="mt-1 block text-[17px] font-semibold text-foreground group-hover:text-primary">{title}</span>
    </Link>
  );
}
