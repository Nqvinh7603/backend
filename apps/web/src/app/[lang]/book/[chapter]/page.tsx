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
    <div className="px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
      <div className="grid max-w-[1200px] gap-10 lg:grid-cols-[15rem_minmax(0,1fr)] xl:gap-12">
        <aside className="hidden lg:block">
          <ChapterToc chapters={chapters} currentId={chapter.id} title={text.toc} tocHref={tocHref} chapterHref={chapterHref} />
        </aside>

        <article className="min-w-0 max-w-[52rem]">
          <Link href={tocHref} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
            <ArrowLeft className="size-4" />
            {strings.web.menu.book}
          </Link>
          <p className="mt-6 text-sm font-medium text-muted-foreground tabular-nums">{text.chapterOf(chapter.number, chapters.length)}</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-balance text-foreground sm:text-[30px] sm:leading-9">{chapter.title}</h1>
          <p className="mt-2 text-base text-muted-foreground">{chapter.goal}</p>
          <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <LevelMeter level={chapter.level} label={strings.levels[chapter.level]} className="text-sm" />
            <span className="tabular-nums">{text.posts(chapter.postCount)}</span>
          </p>

          {/* Màn hẹp không có cột mục lục: một danh sách gập sẵn để nhảy tới bài. */}
          <details className="group mt-6 rounded-2xl bg-card shadow-card ring-1 ring-black/3 lg:hidden dark:ring-white/10">
            <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3.5 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
              {text.inChapter}
              <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <ol className="grid gap-3 border-t border-border px-5 py-4 text-sm">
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
            <section key={node.id} id={node.id} className="mt-12 scroll-mt-24">
              <h2 className="text-xl font-bold text-foreground">{node.title}</h2>
              <div className="mt-4 grid gap-6">
                {node.posts.map((post) => sheets[post.slug] && <SummarySheet key={post.slug} locale={lang} post={post} sheet={sheets[post.slug]} />)}
              </div>
            </section>
          ))}

          <nav className="mt-14 grid gap-3 sm:grid-cols-2" aria-label={text.toc}>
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
    <Link href={href} className={`group rounded-2xl bg-card p-5 shadow-card ring-1 ring-black/3 transition-shadow hover:shadow-card-hover dark:ring-white/10 ${isNext ? "sm:text-right" : ""}`}>
      <span className={`flex items-center gap-1.5 text-sm text-muted-foreground ${isNext ? "sm:justify-end" : ""}`}>
        {!isNext && <ArrowLeft className="size-4" />}
        {label}
        {isNext && <ArrowRight className="size-4" />}
      </span>
      <span className="mt-1 block font-semibold text-foreground group-hover:text-primary">{title}</span>
    </Link>
  );
}
