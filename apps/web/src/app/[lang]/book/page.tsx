import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, PageHeader } from "@/components/page-header";
import { notFound } from "next/navigation";
import { ResumeButton } from "@/features/book/components/reading-position";
import { getBookChapters } from "@/features/book/server/book";
import { bookStrings } from "@/features/book/strings";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { PostsTabs } from "@/features/posts/components/posts-tabs";
import { getStrings, isLocale, localePath } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/book">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.book, description: bookStrings(lang).body } : {};
}

// Mục lục cuốn sách (phương án A): danh sách chương như trang mục lục, nút Đọc tiếp ở đầu.
export default async function BookPage({ params }: PageProps<"/[lang]/book">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const text = bookStrings(lang);
  const chapters = await getBookChapters(lang);
  const postTotal = chapters.reduce((sum, chapter) => sum + chapter.postCount, 0);
  const chapterHref = (id: string) => localePath(lang, `/book/${id}/`);
  const resume = Object.fromEntries(chapters.map((chapter) => [chapter.id, { href: chapterHref(chapter.id), label: text.resume(chapter.number) }]));

  return (
    <PageBody className="max-w-[56rem]">
      <PageHeader title={strings.web.menu.posts} lead={text.body} />
      <PostsTabs locale={lang} active="book" />
      <div>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          {chapters.length > 0 && <ResumeButton start={{ href: chapterHref(chapters[0].id), label: text.start }} resume={resume} />}
          <span className="text-[14px] text-muted-foreground tabular-nums">{text.stats(chapters.length, postTotal)}</span>
        </div>
      </div>

      <h2 className="mt-10 text-[14px] font-semibold text-muted-foreground">{text.toc}</h2>
      <ol className="mt-3 border-y border-border">
        {chapters.map((chapter) => (
          <li key={chapter.id} className="border-b border-border last:border-b-0">
            <Link href={chapterHref(chapter.id)} className="group grid grid-cols-[2.5rem_minmax(0,1fr)] items-baseline gap-x-4 py-5 transition-colors hover:bg-item-hover sm:grid-cols-[3rem_minmax(0,1fr)_auto] sm:px-3">
              <span className="text-[20px] leading-7 font-semibold text-muted-foreground tabular-nums group-hover:text-primary">{chapter.number}</span>
              <span className="min-w-0">
                <span className="block text-[17px] leading-7 font-semibold text-foreground group-hover:text-primary">{chapter.title}</span>
                <span className="mt-1 block text-[15px] leading-6 text-muted-foreground">{chapter.goal}</span>
                <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground sm:hidden">
                  <LevelMeter level={chapter.level} label={strings.levels[chapter.level]} />
                  <span className="tabular-nums">{text.posts(chapter.postCount)}</span>
                </span>
              </span>
              <span className="hidden flex-col items-end gap-1.5 text-[14px] text-muted-foreground sm:flex">
                <span className="tabular-nums">{text.posts(chapter.postCount)}</span>
                <LevelMeter level={chapter.level} label={strings.levels[chapter.level]} />
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </PageBody>
  );
}
