import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ResumeButton } from "@/features/book/components/reading-position";
import { getBookChapters } from "@/features/book/server/book";
import { bookStrings } from "@/features/book/strings";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { getStrings, isLocale, localePath } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/book">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.book, description: bookStrings(lang).body } : {};
}

// Mục lục cuốn sách: mỗi chặng lộ trình một chương, xếp đúng thứ tự học.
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
    <div className="px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
      <div className="max-w-[1100px]">
        <h1 className="text-2xl font-extrabold text-foreground sm:text-[30px] sm:leading-9">{strings.web.menu.book}</h1>
        <p className="mt-2 max-w-2xl text-base leading-[26px] text-muted-foreground">{text.body}</p>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          {chapters.length > 0 && <ResumeButton start={{ href: chapterHref(chapters[0].id), label: text.start }} resume={resume} />}
          <span className="text-sm text-muted-foreground tabular-nums">{text.stats(chapters.length, postTotal)}</span>
        </div>

        <h2 className="mt-12 text-xl font-bold text-foreground">{text.toc}</h2>
        <ol className="mt-4 grid gap-3 md:grid-cols-2">
          {chapters.map((chapter) => (
            <li key={chapter.id} className="flex">
              <Link
                href={chapterHref(chapter.id)}
                className="group flex flex-1 items-start gap-4 rounded-2xl bg-card p-5 shadow-card ring-1 ring-black/3 transition-shadow hover:shadow-card-hover dark:ring-white/10"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-light text-base font-bold text-primary tabular-nums">{chapter.number}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-bold text-foreground group-hover:text-primary">{chapter.title}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{chapter.goal}</span>
                  <span className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <LevelMeter level={chapter.level} label={strings.levels[chapter.level]} />
                    <span className="tabular-nums">{text.posts(chapter.postCount)}</span>
                  </span>
                </span>
                <ChevronRight className="mt-2 size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
