import Link from "next/link";
import { PageBody, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@/features/pro/types";
import { localePath, type Locale } from "@/lib/i18n";
import { courseContent, headingTitle } from "./catalog";
import { CourseFacts } from "./course-facts";
import { CourseLogos, CoursePicture } from "./course-picture";
import { coursePath, isCourseSlug, SETUP_PATH } from "./gate";
import { courseStrings } from "./strings";
import type { CourseOutline } from "./types";

// Trang danh sách khoá học: mỗi khoá một thẻ ngang, hình của khoá bên trái (cùng hình với trang khoá), chữ, giá và nút bên phải. Khoá chưa có chương nào thì không hiện.
export function CoursesIndex({ locale, courses }: { locale: Locale; courses: CourseOutline[] }) {
  const t = courseStrings(locale);
  // Khoá miễn phí đứng trước: dễ hơn và học được ngay. Nút của khoá đứng đầu là nút chính của trang.
  const ordered = [...courses].sort((a, b) => Number(!!b.free) - Number(!!a.free));
  return (
    <PageBody className="@container min-h-dvh">
      <PageHeader isHub title={t.index.title} lead={t.index.lead} />
      <ul className="mt-8 grid gap-5">
        {ordered.map((course, index) => (
          <CourseCard key={course.slug} locale={locale} course={course} isFirst={index === 0} />
        ))}
      </ul>
      <section aria-labelledby="setup" className="mt-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="min-w-0">
          <h2 id="setup" className="text-subhead text-foreground">
            {t.index.setup}
          </h2>
          <p className="mt-1 text-desc text-pretty text-muted-foreground">{t.index.setupBody}</p>
        </div>
        <Button asChild variant="outline" className="shrink-0 self-start sm:self-auto">
          <Link href={localePath(locale, SETUP_PATH)} prefetch={false}>
            {t.index.setupOpen}
          </Link>
        </Button>
      </section>
    </PageBody>
  );
}

function CourseCard({ locale, course, isFirst }: { locale: Locale; course: CourseOutline; isFirst: boolean }) {
  const t = courseStrings(locale);
  if (!isCourseSlug(course.slug)) return null;
  const content = courseContent(course.slug, locale);
  const price = course.free ? t.index.free : course.access.owned ? t.index.owned : course.priceVnd === null ? t.notOnSale : formatVnd(course.priceVnd);
  const hasEarlyPrice = !course.free && !course.access.owned && course.priceVnd !== null && course.priceVnd < course.listPriceVnd;
  return (
    <li>
      <article aria-labelledby={`course-${course.slug}`} className="relative grid overflow-hidden rounded-3xl border border-border bg-card shadow-card transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-card-hover @min-[46rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <CoursePicture slug={course.slug} locale={locale} className="p-5" />
        <div className="flex min-w-0 flex-col p-5 @min-[46rem]:p-7">
          <h2 id={`course-${course.slug}`} className="text-heading text-balance text-foreground">
            {headingTitle(content.title)}
          </h2>
          <p className="mt-2 max-w-prose text-lead text-pretty text-muted-foreground">{content.pitch}</p>
          <CourseLogos logos={content.parts.flatMap((part) => part.logos)} className="mt-4" />
          <div className="mt-auto flex flex-wrap items-end justify-between gap-x-5 gap-y-4 pt-7">
            <div className="min-w-0">
              <p className="text-subhead text-foreground tabular-nums">
                {price}
                {hasEarlyPrice && <s className="ml-2 text-ui font-normal text-muted-foreground">{formatVnd(course.listPriceVnd)}</s>}
              </p>
              <CourseFacts locale={locale} course={course} className="mt-1" />
            </div>
            {/* Vùng bấm của nút phủ cả thẻ. */}
            <Button asChild size="lg" variant={isFirst ? "default" : "outline"} className="w-full after:absolute after:inset-0 after:rounded-3xl @min-[30rem]:w-auto">
              <Link href={localePath(locale, coursePath(course.slug))} prefetch={false} aria-label={`${t.index.open}: ${content.title}`}>
                {t.index.open}
              </Link>
            </Button>
          </div>
        </div>
      </article>
    </li>
  );
}
