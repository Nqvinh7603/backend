import { ChevronLeft, Clock, Download, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import type { SqlTables } from "@/features/coderun/completion/sql";
import type { Heading } from "@/features/posts/server/markdown";
import { localePath, type Locale } from "@/lib/i18n";
import { BuyPanel } from "./buy-panel";
import { courseContent } from "./catalog";
import { ChapterHtml } from "./chapter-html";
import { DoneButton } from "./done-button";
import { coursePath, type CourseSlug } from "./gate";
import { JoinPanel } from "./join-panel";
import { StepReader } from "./step-reader";
import { splitSteps } from "./steps";
import { courseStrings } from "./strings";
import { fileHref, formatSize, nextChapter, type ChapterInfo, type ChapterText, type CourseOutline } from "./types";

// Trang đọc một chương, từng bài một (step-reader.tsx): tải mã nguồn ở bài đầu, đánh dấu xong và chương sau ở bài cuối.
// sqlTables: bảng và cột gợi ý khi gõ trong khối SQL, rỗng khi chương không có khối nào.
export function ChapterReader({ locale, course, chapter, html, headings, sqlTables }: { locale: Locale; course: CourseOutline; chapter: ChapterText; html: string; headings: Heading[]; sqlTables: SqlTables }) {
  const t = courseStrings(locale);
  const next = nextChapter(course.chapters, chapter.number);
  return (
    <StepReader
      key={chapter.number}
      locale={locale}
      course={course}
      chapter={chapter.number}
      steps={splitSteps(html, headings)}
      sqlTables={sqlTables}
      header={<ChapterHeader locale={locale} course={course} chapter={chapter} />}
      shortHeader={<ChapterHeader locale={locale} course={course} chapter={chapter} isShort />}
      files={
        chapter.files.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-2">
            {chapter.files.map((file) => (
              <li key={file.kind} className="min-w-0">
                <Button asChild variant="outline">
                  <a href={fileHref(course.slug, chapter.number, file.kind)} download={file.name}>
                    <Download aria-hidden="true" />
                    {courseContent(course.slug as CourseSlug, locale).files[file.kind]}
                    <span className="font-normal text-muted-foreground tabular-nums">{formatSize(file.size)}</span>
                  </a>
                </Button>
              </li>
            ))}
          </ul>
        )
      }
      end={
        <div className="mt-6">
          <DoneButton key={chapter.number} slug={course.slug} chapter={chapter.number} initial={chapter.done} locale={locale} />
          {!course.access.full && next ? (
            <RestOfCourse locale={locale} course={course} from={next.number} />
          ) : next ? (
            <Link href={localePath(locale, coursePath(course.slug, next.number))} prefetch={false} className="lift mt-6 block rounded-2xl border border-border bg-card p-5 text-item text-foreground wrap-anywhere hover:text-primary">
              {t.reader.next}: {next.number}. {next.title}
            </Link>
          ) : (
            <Link href={localePath(locale, coursePath(course.slug))} prefetch={false} className="mt-6 inline-block text-ui font-semibold text-primary underline-offset-4 hover:underline">
              {t.reader.all}
            </Link>
          )}
        </div>
      }
    />
  );
}

// Cuối chương miễn phí, với người chưa có quyền: còn những chương nào, giá, nút mua. Tên chương vẫn bấm được để xem mô tả.
function RestOfCourse({ locale, course, from }: { locale: Locale; course: CourseOutline; from: number }) {
  const t = courseStrings(locale);
  return (
    <section aria-labelledby="rest" className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
      <h2 id="rest" className="text-item text-foreground">
        {course.free ? t.join.restTitle : t.reader.restTitle}
      </h2>
      <p className="mt-1 text-ui text-muted-foreground">{course.free ? t.join.restBody : t.reader.restBody}</p>
      <ul className="mt-4 mb-6 divide-y divide-border border-y border-border" lang="vi">
        {course.chapters
          .filter((chapter) => chapter.number >= from)
          .map((chapter) => (
            <li key={chapter.number}>
              <Link href={localePath(locale, coursePath(course.slug, chapter.number))} prefetch={false} className="flex gap-3 py-2.5 text-ui text-foreground hover:text-primary">
                <span className="w-5 shrink-0 text-right text-muted-foreground tabular-nums">{chapter.number}</span>
                <span className="min-w-0 wrap-anywhere">{chapter.title}</span>
              </Link>
            </li>
          ))}
      </ul>
      {course.free ? <JoinPanel locale={locale} slug={course.slug} path={coursePath(course.slug, from)} hasTitle={false} /> : <BuyPanel locale={locale} course={course} />}
    </section>
  );
}

// Chương chưa mở với người này: phần mở đầu và một câu phỏng vấn đọc thử (API chỉ trả đúng chừng đó), các mục còn lại, và khung
// mua hoặc đăng nhập. sample null: API không trả kịp, trang vẫn có mô tả và khung mua.
export function LockedChapter({ locale, course, chapter, sample, sqlTables }: { locale: Locale; course: CourseOutline; chapter: ChapterInfo; sample: { opening: string; question: string } | null; sqlTables: SqlTables }) {
  const t = courseStrings(locale);
  const lessons = chapter.lessons?.slice(sample?.opening ? 1 : 0) ?? [];
  const first = sample?.opening ? 2 : 1;
  // Cao bằng khung chờ (CourseSkeleton): chân trang không nhảy vào khung nhìn khi nội dung về.
  return (
    <PageBody className="min-h-dvh max-w-[1040px]">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12">
        <div className="min-w-0">
          <ChapterHeader locale={locale} course={course} chapter={chapter} />
          {chapter.summary && !sample?.opening && <p className="mt-4 text-lead text-foreground wrap-anywhere">{chapter.summary}</p>}
          {sample?.opening && (
            <section aria-label={t.sample.title} className="mt-8">
              <ChapterHtml html={sample.opening} locale={locale} sqlTables={sqlTables} />
            </section>
          )}
          {sample?.question && (
            <section aria-labelledby="sample-question" className="mt-10 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
              <h2 id="sample-question" className="text-meta font-medium text-muted-foreground">
                {t.sample.question}
              </h2>
              <div className="prose mt-2 [&_h3]:mt-0" lang="vi" dangerouslySetInnerHTML={{ __html: sample.question }} />
            </section>
          )}
          {lessons.length > 0 && (
            <section aria-labelledby="sample-rest" className="mt-10">
              <h2 id="sample-rest" className="text-heading text-foreground">
                {t.sample.lessons}
              </h2>
              <ol className="mt-3 divide-y divide-border border-y border-border text-ui text-foreground" lang="vi">
                {lessons.map((lesson, index) => (
                  <li key={lesson} className="grid grid-cols-[2rem_minmax(0,1fr)_1rem] items-center gap-x-2 py-2.5">
                    <span className="text-muted-foreground tabular-nums">{index + first}</span>
                    <span className="min-w-0 wrap-anywhere">{lesson.replaceAll("`", "")}</span>
                    <LockKeyhole className="size-4 text-muted-foreground" aria-hidden="true" />
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
        <aside aria-labelledby="locked" className="min-w-0">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card lg:sticky lg:top-20">
            <h2 id="locked" className="text-item text-foreground">
              {course.free ? t.join.lockedTitle : t.reader.lockedTitle}
            </h2>
            <p className="mt-1 mb-5 text-ui text-muted-foreground">{course.free ? t.join.lockedBody : t.reader.lockedBody}</p>
            {course.free ? <JoinPanel locale={locale} slug={course.slug} path={coursePath(course.slug, chapter.number)} hasTitle={false} /> : <BuyPanel locale={locale} course={course} />}
            <Link href={localePath(locale, coursePath(course.slug, 1))} prefetch={false} className="mt-5 inline-block text-ui font-semibold text-primary underline-offset-4 hover:underline">
              {t.readFree}
            </Link>
          </div>
        </aside>
      </div>
    </PageBody>
  );
}

// isShort: từ bài thứ hai, tên chương lùi thành một dòng để tên bài là chữ lớn nhất.
function ChapterHeader({ locale, course, chapter, isShort = false }: { locale: Locale; course: CourseOutline; chapter: Pick<ChapterInfo, "number" | "title" | "duration" | "published">; isShort?: boolean }) {
  const t = courseStrings(locale);
  return (
    <header>
      <Link href={localePath(locale, coursePath(course.slug))} prefetch={false} className="inline-flex items-center gap-1 text-ui font-semibold text-primary underline-offset-4 hover:underline">
        <ChevronLeft className="size-4" aria-hidden="true" />
        {courseContent(course.slug as CourseSlug, locale).title}
      </Link>
      {isShort ? (
        <h1 className="mt-2 text-ui text-muted-foreground wrap-anywhere" lang="vi">
          {t.reader.chapter(chapter.number)}. {chapter.title}
        </h1>
      ) : (
        <FullTitle locale={locale} chapter={chapter} />
      )}
    </header>
  );
}

function FullTitle({ locale, chapter }: { locale: Locale; chapter: Pick<ChapterInfo, "number" | "title" | "duration" | "published"> }) {
  const t = courseStrings(locale);
  return (
    <>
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
    </>
  );
}
