import Link from "next/link";
import { PageBody, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@/features/pro/types";
import { localePath, type Locale } from "@/lib/i18n";
import { courseContent } from "./catalog";
import { CourseMap } from "./course-map";
import { formatHours, totalHours } from "./curriculum";
import { coursePath, isCourseSlug, SETUP_PATH } from "./gate";
import { courseStrings } from "./strings";
import { doneCount, type CourseOutline } from "./types";

// Trang danh sách khoá học: mỗi khoá một khúc cách nhau bằng kẻ mảnh, hình các phần nằm dưới chữ (không đóng khung ngoài: các phần đã là ô). Khoá chưa có chương nào thì không hiện.
export function CoursesIndex({ locale, courses }: { locale: Locale; courses: CourseOutline[] }) {
  const t = courseStrings(locale);
  // Khoá miễn phí đứng trước: dễ hơn và học được ngay. Nút của khoá đứng đầu là nút chính của trang.
  const ordered = [...courses].sort((a, b) => Number(!!b.free) - Number(!!a.free));
  return (
    <PageBody className="min-h-dvh">
      <PageHeader isHub title={t.index.title} lead={t.index.lead} />
      <ul className="mt-8 divide-y divide-border border-y border-border">
        {ordered.map((course, index) => (
          <CourseCard key={course.slug} locale={locale} course={course} isFirst={index === 0} />
        ))}
      </ul>
      <section aria-labelledby="setup" className="flex flex-col gap-4 py-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 id="setup" className="text-heading text-foreground">
            {t.index.setup}
          </h2>
          <p className="mt-1 text-lead text-pretty text-muted-foreground">{t.index.setupBody}</p>
        </div>
        <Button asChild size="lg" variant="outline" className="shrink-0 self-start sm:self-auto">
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
  const href = localePath(locale, coursePath(course.slug));
  const hours = totalHours(course.chapters);
  const done = doneCount(course.chapters);
  const facts = [t.chapters.count(course.chapters.length), hours && t.chapters.hours(formatHours(hours)), done > 0 && `${done}/${course.chapters.length} ${t.stats.done}`].filter(Boolean).join(", ");
  const price = course.free ? t.index.free : course.access.owned ? t.index.owned : course.priceVnd === null ? t.notOnSale : formatVnd(course.priceVnd);
  return (
    <li className="py-8 sm:py-10">
      <article aria-labelledby={`course-${course.slug}`}>
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between md:gap-10">
          <div className="min-w-0">
            <h2 id={`course-${course.slug}`} className="text-title-sm text-balance text-foreground">
              {content.title}
            </h2>
            <p className="mt-2 max-w-prose text-lead text-pretty text-muted-foreground">{content.pitch}</p>
            <p className="mt-3 text-ui text-foreground tabular-nums">{facts}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-3">
            <p className="text-heading text-foreground tabular-nums">
              {price}
              {!course.free && !course.access.owned && course.priceVnd !== null && course.priceVnd < course.listPriceVnd && <s className="ml-2 text-ui font-normal text-muted-foreground">{formatVnd(course.listPriceVnd)}</s>}
            </p>
            <Button asChild size="lg" variant={isFirst ? "default" : "outline"}>
              <Link href={href} prefetch={false} aria-label={`${t.index.open}: ${content.title}`}>
                {t.index.open}
              </Link>
            </Button>
          </div>
        </div>
        <CourseMap parts={content.parts} className="mt-6" />
      </article>
    </li>
  );
}
