import { ArrowRight, ChevronLeft, Clock, Download } from "lucide-react";
import Link from "next/link";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { TableOfContents } from "@/features/posts/components/table-of-contents";
import type { Heading } from "@/features/posts/server/markdown";
import { localePath, type Locale } from "@/lib/i18n";
import { BuyPanel } from "./buy-panel";
import { DoneButton } from "./done-button";
import { coursePath } from "./gate";
import { courseStrings } from "./strings";
import { fileHref, formatSize, nextChapter, type ChapterInfo, type ChapterText, type CourseOutline } from "./types";

// Trang đọc một chương: cột chữ như bài viết, mục lục bên phải từ xl, tải mã nguồn ở đầu, đánh dấu xong và chương sau ở cuối.
export function ChapterReader({ locale, course, chapter, html, headings }: { locale: Locale; course: CourseOutline; chapter: ChapterText; html: string; headings: Heading[] }) {
  const t = courseStrings(locale);
  const next = nextChapter(course.chapters, chapter.number);
  return (
    <article className="px-4 py-8 sm:px-8 lg:py-10">
      <div className="mx-auto grid max-w-[1140px] gap-12 xl:grid-cols-[minmax(0,1fr)_17rem] 2xl:gap-16">
        <div className="mx-auto w-full min-w-0 max-w-[70ch] xl:mx-0">
          <ChapterHeader locale={locale} course={course} chapter={chapter} />
          {chapter.files.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">
              {chapter.files.map((file) => (
                <li key={file.kind} className="min-w-0">
                  <Button asChild variant="outline">
                    <a href={fileHref(course.slug, chapter.number, file.kind)} download={file.name}>
                      <Download aria-hidden="true" />
                      {t.reader.files[file.kind]}
                      <span className="font-normal text-muted-foreground tabular-nums">{formatSize(file.size)}</span>
                    </a>
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-6 xl:hidden">
            <TableOfContents headings={headings} title={t.reader.onThisPage} variant="inline" />
          </div>
          <div className="prose mt-8" lang="vi" data-reading dangerouslySetInnerHTML={{ __html: html }} />
          <div className="mt-12 flex flex-wrap items-center gap-3 border-t border-border pt-6">
            <DoneButton key={chapter.number} slug={course.slug} chapter={chapter.number} initial={chapter.done} locale={locale} />
          </div>
          {next ? (
            <Link href={localePath(locale, coursePath(course.slug, next.number))} prefetch={false} className="group mt-6 flex items-center justify-between gap-6 border-y border-border py-6 transition-colors hover:bg-item-hover sm:px-4">
              <span className="min-w-0">
                <span className="block text-label text-muted-foreground">{t.reader.next}</span>
                <span className="mt-1 block text-item text-foreground wrap-anywhere group-hover:text-primary">
                  {next.number}. {next.title}
                </span>
              </span>
              <ArrowRight className="size-5 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          ) : (
            <Link href={localePath(locale, coursePath(course.slug))} prefetch={false} className="mt-6 inline-block text-ui font-semibold text-primary underline-offset-4 hover:underline">
              {t.reader.all}
            </Link>
          )}
        </div>
        <aside className="hidden xl:block">
          <div className="scrollbar-clean sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto pb-6">
            <TableOfContents headings={headings} title={t.reader.onThisPage} />
          </div>
        </aside>
      </div>
    </article>
  );
}

// Chương trả phí với người chưa có quyền: API không trả chữ nào của chương, trang chỉ có tên, mô tả công khai và khung giá.
export function LockedChapter({ locale, course, chapter }: { locale: Locale; course: CourseOutline; chapter: ChapterInfo }) {
  const t = courseStrings(locale);
  return (
    <PageBody className="max-w-[44rem]">
      <ChapterHeader locale={locale} course={course} chapter={chapter} />
      {chapter.summary && <p className="mt-4 text-lead text-foreground wrap-anywhere">{chapter.summary}</p>}
      <section aria-labelledby="locked" className="mt-6 border border-border bg-card p-5 sm:p-6">
        <h2 id="locked" className="text-item text-foreground">
          {t.reader.lockedTitle}
        </h2>
        <p className="mt-1 mb-5 text-ui text-muted-foreground">{t.reader.lockedBody}</p>
        <BuyPanel locale={locale} course={course} />
      </section>
      <Link href={localePath(locale, coursePath(course.slug, 1))} prefetch={false} className="mt-5 inline-block text-ui font-semibold text-primary underline-offset-4 hover:underline">
        {t.readFree}
      </Link>
    </PageBody>
  );
}

function ChapterHeader({ locale, course, chapter }: { locale: Locale; course: CourseOutline; chapter: Pick<ChapterInfo, "number" | "title" | "duration" | "published"> }) {
  const t = courseStrings(locale);
  return (
    <header>
      <Link href={localePath(locale, coursePath(course.slug))} prefetch={false} className="inline-flex items-center gap-1 text-ui font-semibold text-primary underline-offset-4 hover:underline">
        <ChevronLeft className="size-4" aria-hidden="true" />
        {t.reader.course}
      </Link>
      <h1 className="mt-4 text-title-sm text-balance text-foreground wrap-anywhere sm:text-title" lang="vi">
        {chapter.title}
      </h1>
      <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-meta font-medium text-muted-foreground">
        <span className="tabular-nums">{t.reader.chapter(chapter.number)}</span>
        {chapter.duration && (
          <span className="flex items-center gap-1.5 tabular-nums" lang="vi">
            <Clock className="size-4" aria-hidden="true" />
            {chapter.duration}
          </span>
        )}
        {!chapter.published && <span className="text-warning">{t.chapters.draft}</span>}
      </p>
      {t.vietnameseOnly && <p className="mt-2 text-meta text-muted-foreground">{t.vietnameseOnly}</p>}
    </header>
  );
}
